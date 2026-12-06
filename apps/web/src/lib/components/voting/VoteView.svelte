<script lang="ts">
  import type {
    Ballot,
    BallotFormat,
    BallotResponse,
    Pick,
    ResultsResponse,
    VotesResponse,
    VotingView,
  } from "@draft/api";
  import { tick } from "svelte";
  import { resolve } from "$app/paths";
  import { ApiError } from "#lib/api/client.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { authPage } from "#lib/session/return-room.ts";
  import { AUDIENCE_LABELS } from "#lib/rooms/settings.ts";
  import { timeLeft, voteCount, type VoteApi } from "#lib/voting/ballot.ts";
  import { voteShareText } from "#lib/voting/share.ts";
  import SaveDraftPrompt from "../account/SaveDraftPrompt.svelte";
  import ErrorAlert from "../ErrorAlert.svelte";
  import DraftSettings from "../DraftSettings.svelte";
  import Lineups from "../Lineups.svelte";
  import ShareButton from "../ShareButton.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import * as Card from "../ui/card/index.ts";
  import OwnerVotingPanel from "./OwnerVotingPanel.svelte";
  import PlaceBreakdown from "./PlaceBreakdown.svelte";
  import VoteBallot from "./VoteBallot.svelte";

  let {
    code,
    access,
    results: serverResults,
    shareUrl,
    api,
    guest = false,
    clock = Date.now,
    pollMs = 15_000,
    livePollMs = 60_000,
  }: {
    code: string;
    access: "public" | "players_only" | "not_finished";
    /** The lineups the server loaded, or `null` in players-only rooms. */
    results: ResultsResponse | null;
    shareUrl: string;
    api: VoteApi;
    /** Known to be a guest, not signed in: a player is offered an account to keep the draft. */
    guest?: boolean;
    clock?: () => number;
    /** How often the page checks for other people's votes and the owner's changes. */
    pollMs?: number;
    /** How often it checks while changes are pushed to it as well, in case one goes missing. */
    livePollMs?: number;
  } = $props();

  let ballot = $state<BallotResponse | null>(null);
  let votes = $state<VotesResponse | null>(null);
  let isOwner = $state(false);
  let loadedResults = $state<ResultsResponse | null>(null);
  let failure = $state<unknown>(null);
  let yourPlayerId = $state<string | null>(null);
  // svelte-ignore state_referenced_locally
  let now = $state(clock());

  // What this browser loaded with its own token wins: the server's copy hides the
  // names from everyone while voting is open, players included.
  const results = $derived(loadedResults ?? serverResults);
  const voting = $derived(ballot?.voting);
  const closed = $derived(!!voting && (voting.closed || Date.parse(voting.closesAt) <= now));
  const you = $derived(ballot?.you);
  /** Nothing is left for you to do on the ballot: you voted or abstained, or there's nothing to vote on. */
  const settled = $derived(
    !!ballot &&
      (closed || !!ballot.you.ballot || ballot.you.abstained || ballot.you.opponentConceded),
  );
  /** Filling in the ballot: the draft settings go next to it, where the lineups get ranked. */
  const ranking = $derived(!settled && !!you?.voterKind);
  const lineupOf = (playerId: string) =>
    ballot?.lineups.find((lineup) => lineup.playerId === playerId);
  const nameOf = (playerId: string) => lineupOf(playerId)?.displayName ?? "Unknown";
  const colorOf = (playerId: string) => lineupOf(playerId)?.color ?? null;
  /** Your color as a player, for the circles marking your vote. The crowd has none. */
  const yourColor = $derived(
    you?.voterKind === "player" && yourPlayerId ? colorOf(yourPlayerId) : null,
  );
  const ballotCount = $derived(votes?.ballots ?? 0);
  const candidates = $derived(
    (you?.candidates ?? []).map(
      (playerId) => lineupOf(playerId) ?? { playerId, displayName: "Unknown", color: null },
    ),
  );

  async function refreshVotes() {
    try {
      votes = await api.votes();
    } catch (error) {
      failure = error;
    }
  }

  $effect(() => {
    if (access === "not_finished") return;
    let current = true;
    Promise.all([
      api.ballot(),
      api.votes(),
      // Only to show the owner's controls and your color: without it, the page still works.
      api.room().catch(() => null),
      serverResults && !serverResults.anonymous
        ? Promise.resolve(null)
        : api.results().catch(() => null),
    ]).then(
      ([b, v, room, r]) => {
        if (!current) return;
        ballot = b;
        votes = v;
        isOwner = room?.you?.isOwner ?? false;
        yourPlayerId = room?.you?.playerId ?? null;
        loadedResults = r;
      },
      (error: unknown) => current && (failure = error),
    );
    return () => (current = false);
  });

  // The time left ticks down, and the results load once the window runs out.
  $effect(() => {
    const timer = setInterval(() => (now = clock()), 30_000);
    return () => clearInterval(timer);
  });
  let refreshedOnClose = false;
  $effect(() => {
    if (closed && votes && !votes.final && !refreshedOnClose) {
      refreshedOnClose = true;
      void refreshVotes();
    }
  });
  // The names show once voting closes: the lineups loaded while it was open have labels.
  let namesRequested = false;
  $effect(() => {
    if (closed && results?.anonymous && !namesRequested) {
      namesRequested = true;
      api.results().then(
        (r) => (loadedResults = r),
        () => {},
      );
    }
  });

  // Other people's ballots and the owner's changes, like a head-to-head opponent
  // conceding or the owner closing voting: the room server says when one happens,
  // and the page reads it over HTTP. Polling covers a connection that's down.
  // Bumped by this page's own changes, so a poll that started before one can't undo it.
  let revision = 0;
  async function poll() {
    const started = revision;
    try {
      const [b, v] = await Promise.all([api.ballot(), api.votes()]);
      if (revision !== started) return;
      ballot = b;
      votes = v;
      now = clock();
    } catch {
      // Keep showing what's there: the next poll tries again.
    }
  }

  // One read at a time: changes that arrive during one get a single read after it.
  let reading: Promise<void> | null = null;
  let readAgain = false;
  function refresh() {
    if (reading) {
      readAgain = true;
      return;
    }
    reading = poll().finally(() => {
      reading = null;
      if (readAgain) {
        readAgain = false;
        refresh();
      }
    });
  }

  let live = $state(false);
  const polling = $derived(!!ballot && !closed);
  $effect(() => {
    if (!polling || !api.watch) return;
    const stop = api.watch({ onChange: refresh, onLive: (value) => (live = value) });
    return () => {
      stop();
      live = false;
    };
  });
  $effect(() => {
    if (!polling) return;
    const timer = setInterval(refresh, live ? livePollMs : pollMs);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });

  /** Runs a ballot call, and refreshes the view if it was out of date: show what happened instead. */
  async function catchingStale<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ApiError && error.code === "opponent_conceded") refresh();
      throw error;
    }
  }
  const submit = (ranking: string[]) => catchingStale(() => api.submit(ranking));
  const abstain = () => catchingStale(() => api.abstain());

  let cardHeading = $state<HTMLElement | null>(null);

  /**
   * The card moves from below the lineups to the top once you've voted, so the
   * page follows it there, and focus moves with it for screen readers.
   */
  async function showCard() {
    await tick();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    window.scrollTo?.({ top: 0, behavior: reduce ? "auto" : "smooth" });
    cardHeading?.focus({ preventScroll: true });
  }

  function abstained() {
    revision++;
    if (ballot) ballot = { ...ballot, you: { ...ballot.you, abstained: true } };
    void refreshVotes();
    void showCard();
  }

  function voted(cast: Ballot) {
    revision++;
    if (ballot) ballot = { ...ballot, you: { ...ballot.you, ballot: cast } };
    void refreshVotes();
    void showCard();
  }

  function votingChanged(next: VotingView) {
    revision++;
    if (ballot) ballot = { ...ballot, voting: next };
    now = clock();
    void refreshVotes();
  }
</script>

{#snippet standings(tally: Pick, format: BallotFormat)}
  {#if !closed && tally.ballots === 0}
    <p class="text-sm text-muted-foreground">No votes yet.</p>
  {:else}
    <PlaceBreakdown pick={tally} {format} {nameOf} {colorOf} live={!closed} />
  {/if}
{/snippet}

{#snippet lineups()}
  <!-- Outside the vote's loading state, so the server renders the lineups for link previews and no-JS readers. -->
  {#if access !== "not_finished" && results}
    <section class="flex flex-col gap-3" aria-labelledby="lineups-heading">
      <h2 id="lineups-heading" class="text-xl font-semibold">The lineups</h2>
      <!-- Waits for the ballot, so it doesn't show here and then jump into the ballot. -->
      {#if ballot && !ranking}
        <DraftSettings genres={results.genres} decades={results.decades} budget={results.budget} />
      {/if}
      <Lineups players={results.players} />
    </section>
  {/if}
{/snippet}

<h1 class="text-2xl font-bold tracking-tight">Vote on room {code}</h1>

<!-- Lineups first while there's a ballot to fill in, so voters judge them before ranking; the standings or results first after. -->
{#if !settled}{@render lineups()}{/if}

{#if access === "not_finished"}
  <p>Voting opens when the draft ends.</p>
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if failure}
  <ErrorAlert message={errorMessage(failure)} />
{:else if !ballot || !voting || !you || !votes}
  <p role="status" class="text-muted-foreground">Loading the vote…</p>
{:else}
  <!-- One card for the whole vote: the ballot, then the live standings, then the results. -->
  <Card.Root>
    <Card.Header>
      <Card.Title>
        <h2 bind:this={cardHeading} tabindex="-1" class="outline-none">
          {closed ? "Results" : settled && votes.tally ? "Live standings" : "Your vote"}
        </h2>
      </Card.Title>
      <Card.Description>
        <span class="flex flex-wrap items-center gap-2">
          <Badge variant={voting.visibility === "public" ? "secondary" : "outline"}>
            {voting.visibility === "public" ? "Public room" : "Private room"}
          </Badge>
          {#if closed}
            Voting has closed.
          {:else}
            {AUDIENCE_LABELS[voting.audience]}
          {/if}
        </span>
      </Card.Description>
    </Card.Header>
    <Card.Content class="flex flex-col gap-5">
      {#if !closed}
        <!-- Its own section, so the clock isn't buried in a sentence. -->
        <div
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border px-4 py-3 {voting.endingEarly
            ? 'border-primary/40 bg-primary/5'
            : 'bg-muted/40'}"
        >
          <div>
            <p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Time left
            </p>
            <p class="text-xl font-semibold whitespace-nowrap tabular-nums first-letter:uppercase">
              {timeLeft(voting.closesAt, now).replace(/ left$/, "")}
            </p>
          </div>
          {#if voting.endingEarly}
            <Badge>Everyone has voted</Badge>
          {/if}
        </div>
      {/if}
      {#if ranking && you.voterKind}
        <!-- Next to the ranking, where the lineups get judged. -->
        <DraftSettings
          genres={results?.genres}
          decades={results?.decades}
          budget={results?.budget}
        />
        <VoteBallot
          format={voting.format}
          voterKind={you.voterKind}
          {candidates}
          lineupCount={ballot.lineups.length}
          {submit}
          onvoted={voted}
          {abstain}
          onabstained={abstained}
        />
      {:else if !settled && you.signedOutPlayer}
        <p>
          You play in this room.
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- authPage uses resolve(), with ?room= added -->
          <a href={authPage("/sign-in", code)}>Sign in</a> to vote as yourself.
        </p>
      {:else if !settled}
        <p>Only the players in this room can vote.</p>
      {:else}
        {#if !closed && (you.ballot || you.opponentConceded || you.abstained)}
          <div class="rounded-lg border bg-muted/40 px-4 py-3">
            <p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Your ballot
            </p>
            {#if you.ballot}
              <div class="flex flex-wrap items-baseline gap-x-3 text-xl font-semibold">
                <span class="sr-only">You voted</span>
                <ol class="contents" aria-label="Your ballot">
                  {#each you.ballot.ranking as playerId, index (playerId)}
                    <li>
                      {#if you.ballot.ranking.length > 1}<span class="tabular-nums"
                          >{index + 1}.</span
                        >{/if}
                      {nameOf(playerId)}
                    </li>
                  {/each}
                </ol>
              </div>
            {:else if you.opponentConceded}
              <p class="text-sm">
                {nameOf(you.candidates[0] ?? "")} conceded to you, so there's nothing left for you to
                vote on.
              </p>
            {:else}
              <p class="text-xl font-semibold">You abstained.</p>
            {/if}
          </div>
        {/if}
        {#if votes.tally && closed && votes.tally.ballots > 0}
          <PlaceBreakdown
            pick={votes.tally}
            format={voting.format}
            {nameOf}
            {colorOf}
            yours={you.ballot?.ranking}
            {yourColor}
          />
        {:else if votes.tally}
          {@render standings(votes.tally, voting.format)}
        {:else if closed}
          <p role="status" class="text-muted-foreground">Loading the results…</p>
        {:else}
          <div class="rounded-lg border bg-muted/40 px-4 py-3">
            <p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Votes in
            </p>
            <p class="text-xl font-semibold">{voteCount(ballotCount)} so far</p>
            <p class="text-sm text-muted-foreground">The results show here when voting closes.</p>
          </div>
        {/if}
      {/if}
    </Card.Content>
    <!-- After the vote (or abstaining), not before it, so the ballot comes first. -->
    {#if guest && you.voterKind === "player" && settled}
      <Card.Footer class="border-t">
        <SaveDraftPrompt {code} />
      </Card.Footer>
    {/if}
  </Card.Root>

  {#if isOwner && !closed}
    <OwnerVotingPanel
      {code}
      {voting}
      {shareUrl}
      update={api.update}
      close={api.close}
      onchange={votingChanged}
    />
  {:else if !closed && voting.audience !== "players"}
    <!-- Anyone with the link can vote, so anyone here can pass it on. -->
    <div class="flex flex-wrap items-center gap-2">
      <ShareButton
        {code}
        url={shareUrl}
        text={voteShareText(code, voting.audience)}
        label="Share the vote"
        variant="outline"
      />
    </div>
  {/if}
{/if}

{#if settled}{@render lineups()}{/if}
