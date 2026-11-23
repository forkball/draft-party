<script lang="ts">
  import type {
    Ballot,
    BallotFormat,
    BallotResponse,
    ResultsResponse,
    VotesResponse,
    VotingView,
  } from "@draft/api";
  import { resolve } from "$app/paths";
  import { ApiError } from "#lib/api-client.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { AUDIENCE_LABELS } from "#lib/settings.ts";
  import { timeLeft, type VoteApi } from "#lib/voting.ts";
  import SaveDraftPrompt from "../account/SaveDraftPrompt.svelte";
  import ErrorAlert from "../ErrorAlert.svelte";
  import Lineups from "../Lineups.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import OwnerVotingPanel from "./OwnerVotingPanel.svelte";
  import Standings from "./Standings.svelte";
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
  } = $props();

  let ballot = $state<BallotResponse | null>(null);
  let votes = $state<VotesResponse | null>(null);
  let isOwner = $state(false);
  let loadedResults = $state<ResultsResponse | null>(null);
  let failure = $state<unknown>(null);
  /** A player who abstained opened the ballot again, to vote after all. */
  let votingAnyway = $state(false);
  // svelte-ignore state_referenced_locally
  let now = $state(clock());

  const results = $derived(serverResults ?? loadedResults);
  const voting = $derived(ballot?.voting);
  const closed = $derived(!!voting && (voting.closed || Date.parse(voting.closesAt) <= now));
  const you = $derived(ballot?.you);
  /** Nothing is left for you to do on the ballot: you voted or abstained, or there's nothing to vote on. */
  const settled = $derived(
    !!ballot &&
      (closed ||
        !!ballot.you.ballot ||
        (ballot.you.abstained && !votingAnyway) ||
        ballot.you.opponentConceded),
  );
  const nameOf = (playerId: string) =>
    ballot?.lineups.find((lineup) => lineup.playerId === playerId)?.displayName ?? "Unknown";
  const ballotCount = $derived(votes ? votes.ballots.players + votes.ballots.crowd : 0);
  const candidates = $derived(
    (you?.candidates ?? []).map((playerId) => ({ playerId, displayName: nameOf(playerId) })),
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
      // Only to show the owner's controls: without it, the page still works.
      api.room().catch(() => null),
      serverResults ? Promise.resolve(null) : api.results().catch(() => null),
    ]).then(
      ([b, v, room, r]) => {
        if (!current) return;
        ballot = b;
        votes = v;
        isOwner = room?.you?.isOwner ?? false;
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

  // Other people's ballots and the owner's changes don't reach this page any
  // other way: a head-to-head opponent conceding, say, or the owner closing voting.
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

  const polling = $derived(!!ballot && !closed);
  $effect(() => {
    if (!polling) return;
    const timer = setInterval(poll, pollMs);
    const onVisible = () => document.visibilityState === "visible" && void poll();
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
      if (error instanceof ApiError && error.code === "opponent_conceded") void poll();
      throw error;
    }
  }
  const submit = (ranking: string[]) => catchingStale(() => api.submit(ranking));
  const abstain = () => catchingStale(() => api.abstain());

  function abstained() {
    revision++;
    votingAnyway = false;
    if (ballot) ballot = { ...ballot, you: { ...ballot.you, abstained: true } };
    void refreshVotes();
  }

  function voted(cast: Ballot) {
    revision++;
    if (ballot) ballot = { ...ballot, you: { ...ballot.you, ballot: cast } };
    void refreshVotes();
  }

  function votingChanged(next: VotingView) {
    revision++;
    if (ballot) ballot = { ...ballot, voting: next };
    now = clock();
    void refreshVotes();
  }
</script>

{#snippet live(tallies: NonNullable<VotesResponse["tallies"]>, format: BallotFormat)}
  <section class="flex flex-col gap-3" aria-labelledby="live-heading">
    <h2 id="live-heading" class="text-xl font-semibold">Live: voting still open</h2>
    <Standings title="Players' pick" pick={tallies.players} {format} {nameOf} />
    {#if tallies.crowd}
      <Standings
        title="Crowd pick"
        empty="No votes from outside the group yet."
        pick={tallies.crowd}
        {format}
        {nameOf}
      />
    {/if}
  </section>
{/snippet}

<h1 class="text-2xl font-bold tracking-tight">Vote on room {code}</h1>

{#if access === "not_finished"}
  <p>Voting opens when the draft ends.</p>
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if failure}
  <ErrorAlert message={errorMessage(failure)} />
{:else if !ballot || !voting || !you || !votes}
  <p role="status" class="text-muted-foreground">Loading the vote…</p>
{:else}
  <p class="text-sm text-muted-foreground">
    {#if closed}
      Voting has closed.
    {:else}
      <span class="font-medium text-foreground">{timeLeft(voting.closesAt, now)}</span> ·
      {AUDIENCE_LABELS[voting.audience]}
    {/if}
  </p>

  {#if closed}
    <section class="flex flex-col gap-3" aria-labelledby="results-heading">
      <h2 id="results-heading" class="text-xl font-semibold">Results</h2>
      {#if votes.tallies}
        <Standings
          title="Players' pick"
          pick={votes.tallies.players}
          format={voting.format}
          {nameOf}
        />
        {#if votes.tallies.crowd}
          <Standings
            title="Crowd pick"
            empty={closed
              ? "Nobody outside the group voted."
              : "No votes from outside the group yet."}
            pick={votes.tallies.crowd}
            format={voting.format}
            {nameOf}
          />
        {/if}
      {:else}
        <p role="status" class="text-muted-foreground">Loading the results…</p>
      {/if}
    </section>
  {:else if you.ballot}
    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Your vote</h2></Card.Title>
        <Card.Description>Votes are final.</Card.Description>
      </Card.Header>
      <Card.Content>
        <ol class="flex flex-col gap-1" aria-label="Your ballot">
          {#each you.ballot.ranking as playerId, index (playerId)}
            <li>
              {#if you.ballot.ranking.length > 1}<span class="font-mono tabular-nums"
                  >{index + 1}.</span
                >{/if}
              {nameOf(playerId)}
            </li>
          {/each}
        </ol>
      </Card.Content>
    </Card.Root>

    {#if you.voterKind === "player" && votes.tallies}
      {@render live(votes.tallies, voting.format)}
    {:else}
      <p>
        {ballotCount} ballot{ballotCount === 1 ? "" : "s"} in. The results show here when voting closes.
      </p>
    {/if}
  {:else if you.opponentConceded}
    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Your vote</h2></Card.Title>
        <Card.Description>
          {nameOf(you.candidates[0] ?? "")} conceded to you, so there's nothing left for you to vote on.
        </Card.Description>
      </Card.Header>
    </Card.Root>
    {#if votes.tallies}{@render live(votes.tallies, voting.format)}{/if}
  {:else if you.abstained && !votingAnyway}
    <Card.Root>
      <Card.Header>
        <Card.Title><h2>Your vote</h2></Card.Title>
        <Card.Description>You abstained. You can still vote until voting closes.</Card.Description>
      </Card.Header>
      <Card.Content>
        <Button variant="secondary" onclick={() => (votingAnyway = true)}>Vote instead</Button>
      </Card.Content>
    </Card.Root>
    {#if votes.tallies}{@render live(votes.tallies, voting.format)}{/if}
  {:else if you.voterKind}
    {#if you.voterKind === "player"}
      <p class="text-sm text-muted-foreground">Vote or abstain to see the live standings.</p>
    {/if}
    <VoteBallot
      format={voting.format}
      voterKind={you.voterKind}
      {candidates}
      {submit}
      onvoted={voted}
      {abstain}
      onabstained={abstained}
    />
  {:else}
    <p>Only the players in this room can vote.</p>
  {/if}

  <!-- After the vote (or abstaining), not before it, so the ballot comes first. -->
  {#if guest && you.voterKind === "player" && settled}
    <SaveDraftPrompt {code} />
  {/if}

  {#if isOwner && !closed}
    <OwnerVotingPanel
      {code}
      {voting}
      {shareUrl}
      update={api.update}
      close={api.close}
      onchange={votingChanged}
    />
  {/if}
{/if}

<!-- Outside the vote's loading state, so the server renders the lineups for link previews and no-JS readers. -->
{#if access !== "not_finished" && results}
  <section class="flex flex-col gap-3" aria-labelledby="lineups-heading">
    <h2 id="lineups-heading" class="text-xl font-semibold">The lineups</h2>
    <Lineups players={results.players} />
  </section>
{/if}
