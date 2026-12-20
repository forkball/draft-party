import type {
  Ballot,
  BallotResponse,
  ResultsResponse,
  VotesResponse,
  VotingView,
} from "@draft/api";
import { ApiError } from "#lib/api/client.ts";
import type { VoteApi } from "./ballot.ts";

export interface VotePageOptions {
  access: "public" | "players_only" | "not_finished";
  /** The lineups the server loaded, or `null` in players-only rooms. */
  results: ResultsResponse | null;
  api: VoteApi;
  clock?: () => number;
  /** How often the page checks for other people's votes and the owner's changes. */
  pollMs?: number;
  /** How often it checks while changes are pushed to it as well, in case one goes missing. */
  livePollMs?: number;
}

/**
 * One vote page's state: the ballot, the votes and the lineups over HTTP, kept fresh by
 * polling and by the room server's change notices, and merged with this page's own votes.
 * Call `start()`, and the function it returns to stop.
 */
export class VotePage {
  ballot = $state<BallotResponse | null>(null);
  votes = $state<VotesResponse | null>(null);
  isOwner = $state(false);
  failure = $state<unknown>(null);
  now = $state(0);
  /** Whether the room server is pushing changes, so polling can slow down. */
  live = $state(false);
  /**
   * The lineups. What this browser loads with its own token wins: the server's copy hides the
   * names from everyone while voting is open, players included.
   */
  results = $state<ResultsResponse | null>(null);
  private yourPlayerId = $state<string | null>(null);

  nameOf = (playerId: string) => this.lineupOf(playerId)?.displayName ?? "Unknown";
  colorOf = (playerId: string) => this.lineupOf(playerId)?.color ?? null;
  lineupNameOf = (playerId: string) => this.lineupOf(playerId)?.lineupName ?? null;

  readonly voting = $derived(this.ballot?.voting);
  readonly you = $derived(this.ballot?.you);
  /** A number, so the clock only re-arms when the time changes, not on every poll. */
  private readonly closesAt = $derived(this.voting ? Date.parse(this.voting.closesAt) : Infinity);
  readonly closed = $derived(!!this.voting && (this.voting.closed || this.closesAt <= this.now));
  private readonly opensAt = $derived(this.voting ? Date.parse(this.voting.opensAt) : 0);
  /** The players are naming their lineups: no ballot until voting opens. */
  readonly naming = $derived(!!this.voting?.naming && !this.closed && this.now < this.opensAt);
  /** Nothing is left for you to do on the ballot: you voted or abstained, or there's nothing to vote on. */
  readonly settled = $derived(
    !!this.ballot &&
      (this.closed ||
        !!this.ballot.you.ballot ||
        this.ballot.you.abstained ||
        this.ballot.you.opponentConceded),
  );
  /** Filling in the ballot. */
  readonly ranking = $derived(!this.naming && !this.settled && !!this.you?.voterKind);
  /** Your color as a player, for the circles marking your vote. The crowd has none. */
  readonly yourColor = $derived(
    this.you?.voterKind === "player" && this.yourPlayerId ? this.colorOf(this.yourPlayerId) : null,
  );
  /** Your own lineup, as a player: on a ranked ballot, its place scores nothing. */
  readonly yourLineup = $derived(this.you?.lineup ?? null);
  /** Your own lineup's name and color, to show beside your opponent's on a head-to-head ballot. */
  readonly yourBallotLineup = $derived(
    this.yourLineup ? (this.lineupOf(this.yourLineup) ?? null) : null,
  );
  /**
   * Your ballot, to mark in the standings where you placed each lineup. Your own
   * lineup's place scored nothing, so it isn't marked.
   */
  readonly yourMarks = $derived(
    (this.you?.ballot?.ranking ?? []).map((id) => (id === this.yourLineup ? null : id)),
  );
  readonly ballotCount = $derived(this.votes?.ballots ?? 0);
  readonly candidates = $derived(
    (this.you?.candidates ?? []).map(
      (playerId) =>
        this.lineupOf(playerId) ?? {
          playerId,
          displayName: "Unknown",
          color: null,
          lineupName: null,
        },
    ),
  );
  /** You play here and the players are naming their lineups, so you can name yours. */
  readonly canNameLineup = $derived(!!this.yourLineup && this.naming);
  /**
   * The lineups to list, with the names their players gave them as the ballot has them: the
   * ballot is read again as the vote goes on, and the lineups aren't.
   */
  readonly shownResults = $derived.by(() => {
    const results = this.results;
    if (!results || !this.ballot) return results;
    return {
      ...results,
      players: results.players.map((player) => {
        const lineup = this.lineupOf(player.playerId);
        return lineup ? { ...player, lineupName: lineup.lineupName } : player;
      }),
    };
  });
  private readonly polling = $derived(!!this.ballot && !this.closed);

  private readonly api: VoteApi;
  private readonly clock: () => number;
  // Bumped by this page's own changes, so a poll that started before one can't undo it.
  private revision = 0;
  private reading: Promise<void> | null = null;
  private readAgain = false;
  private stopped = false;

  constructor(private readonly options: VotePageOptions) {
    this.api = options.api;
    this.clock = options.clock ?? Date.now;
    this.now = this.clock();
    this.results = options.results;
  }

  /** A lineup's artists, as billed. */
  artistsOf = (playerId: string) =>
    this.results?.players.find((player) => player.playerId === playerId)?.lineup ?? [];

  private lineupOf(playerId: string) {
    return this.ballot?.lineups.find((lineup) => lineup.playerId === playerId);
  }

  /** Loads the vote, ticks the clock, and keeps the ballot and votes fresh until voting closes. */
  start(): () => void {
    return $effect.root(() => {
      if (this.options.access !== "not_finished") this.load();

      // The time left ticks down, and the results load once the window runs out:
      // every second while naming and in the last minute, which count down in seconds.
      $effect(() => {
        if (this.closed) return;
        const timer = setTimeout(
          () => (this.now = this.clock()),
          this.naming || this.closesAt - this.now < 60_000 ? 1_000 : 30_000,
        );
        return () => clearTimeout(timer);
      });

      // Once naming runs out, the ballot is read again, with everyone's names.
      let namingSeen = false;
      $effect(() => {
        if (this.naming) namingSeen = true;
        else if (namingSeen) {
          namingSeen = false;
          this.refresh();
        }
      });

      let refreshedOnClose = false;
      $effect(() => {
        if (this.closed && this.votes && !this.votes.final && !refreshedOnClose) {
          refreshedOnClose = true;
          void this.refreshVotes();
        }
      });

      // The names show once voting closes: the lineups loaded while it was open have labels.
      let namesRequested = false;
      $effect(() => {
        if (this.closed && this.results?.anonymous && !namesRequested) {
          namesRequested = true;
          this.api.results().then(
            (r) => (this.results = r),
            () => {},
          );
        }
      });

      // Other people's ballots and the owner's changes, like a head-to-head opponent
      // conceding or the owner closing voting: the room server says when one happens,
      // and the page reads it over HTTP. Polling covers a connection that's down.
      $effect(() => {
        if (!this.polling || !this.api.watch) return;
        const stop = this.api.watch({
          onChange: this.refresh,
          onLive: (value) => (this.live = value),
        });
        return () => {
          stop();
          this.live = false;
        };
      });
      $effect(() => {
        if (!this.polling) return;
        const timer = setInterval(
          this.refresh,
          this.live ? (this.options.livePollMs ?? 60_000) : (this.options.pollMs ?? 15_000),
        );
        const onVisible = () => document.visibilityState === "visible" && this.refresh();
        document.addEventListener("visibilitychange", onVisible);
        return () => {
          clearInterval(timer);
          document.removeEventListener("visibilitychange", onVisible);
        };
      });

      return () => (this.stopped = true);
    });
  }

  private load() {
    const { results } = this.options;
    Promise.all([
      this.api.ballot(),
      this.api.votes(),
      // Only to show the owner's controls and your color: without it, the page still works.
      this.api.room().catch(() => null),
      results && !results.anonymous ? Promise.resolve(null) : this.api.results().catch(() => null),
    ]).then(
      ([ballot, votes, room, loaded]) => {
        if (this.stopped) return;
        this.ballot = ballot;
        this.votes = votes;
        this.isOwner = room?.you?.isOwner ?? false;
        this.yourPlayerId = room?.you?.playerId ?? null;
        if (loaded) this.results = loaded;
      },
      (error: unknown) => {
        if (!this.stopped) this.failure = error;
      },
    );
  }

  private async refreshVotes() {
    try {
      this.votes = await this.api.votes();
    } catch (error) {
      this.failure = error;
    }
  }

  private async poll() {
    const started = this.revision;
    try {
      const [ballot, votes] = await Promise.all([this.api.ballot(), this.api.votes()]);
      if (this.revision !== started) return;
      this.ballot = ballot;
      this.votes = votes;
      this.now = this.clock();
    } catch {
      // Keep showing what's there: the next poll tries again.
    }
  }

  /** Reads the ballot and votes again. One read at a time: calls during one get a single read after it. */
  refresh = () => {
    if (this.reading) {
      this.readAgain = true;
      return;
    }
    this.reading = this.poll().finally(() => {
      this.reading = null;
      if (this.readAgain) {
        this.readAgain = false;
        this.refresh();
      }
    });
  };

  /** Runs a ballot call, and refreshes the view if it was out of date: show what happened instead. */
  private async catchingStale<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ApiError && error.code === "opponent_conceded") this.refresh();
      throw error;
    }
  }
  submit = (ranking: string[]) => this.catchingStale(() => this.api.submit(ranking));
  abstain = () => this.catchingStale(() => this.api.abstain());

  /** Records that you abstained. */
  abstained() {
    this.revision++;
    if (this.ballot) this.ballot = { ...this.ballot, you: { ...this.ballot.you, abstained: true } };
    void this.refreshVotes();
  }

  /** Records the ballot you cast. */
  voted(cast: Ballot) {
    this.revision++;
    if (this.ballot) this.ballot = { ...this.ballot, you: { ...this.ballot.you, ballot: cast } };
    void this.refreshVotes();
  }

  /** Names your lineup, or skips naming it with `null`, and shows it at once. */
  nameLineup = async (lineupName: string | null) => {
    const named = await this.api.nameLineup(lineupName);
    this.revision++;
    const own = this.yourLineup;
    if (this.ballot && own) {
      this.ballot = {
        ...this.ballot,
        lineups: this.ballot.lineups.map((lineup) =>
          lineup.playerId === own ? { ...lineup, lineupName: named.lineupName } : lineup,
        ),
      };
    }
    // The last player to name theirs opens voting, so read the vote again.
    this.refresh();
    return named;
  };

  /** Takes the owner's change to the voting window. */
  votingChanged(next: VotingView) {
    this.revision++;
    if (this.ballot) this.ballot = { ...this.ballot, voting: next };
    this.now = this.clock();
    void this.refreshVotes();
  }
}
