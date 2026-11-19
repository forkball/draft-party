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
  import { errorMessage } from "#lib/errors.ts";
  import { AUDIENCE_LABELS } from "#lib/settings.ts";
  import { timeLeft, type VoteApi } from "#lib/voting.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import Lineups from "../Lineups.svelte";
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
    clock = Date.now,
  }: {
    code: string;
    access: "public" | "players_only" | "not_finished";
    /** The lineups the server loaded, or `null` in players-only rooms. */
    results: ResultsResponse | null;
    shareUrl: string;
    api: VoteApi;
    clock?: () => number;
  } = $props();

  let ballot = $state<BallotResponse | null>(null);
  let votes = $state<VotesResponse | null>(null);
  let isOwner = $state(false);
  let loadedResults = $state<ResultsResponse | null>(null);
  let failure = $state<unknown>(null);
  // svelte-ignore state_referenced_locally
  let now = $state(clock());

  const results = $derived(serverResults ?? loadedResults);
  const voting = $derived(ballot?.voting);
  const closed = $derived(!!voting && (voting.closed || Date.parse(voting.closesAt) <= now));
  const you = $derived(ballot?.you);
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

  function voted(cast: Ballot) {
    if (ballot) ballot = { ...ballot, you: { ...ballot.you, ballot: cast } };
    void refreshVotes();
  }

  function votingChanged(next: VotingView) {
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
  {:else if you.voterKind}
    {#if you.voterKind === "player"}
      <p class="text-sm text-muted-foreground">Vote to unlock the live standings.</p>
    {/if}
    <VoteBallot
      format={voting.format}
      voterKind={you.voterKind}
      {candidates}
      submit={api.submit}
      onvoted={voted}
    />
  {:else}
    <p>Only the players in this room can vote.</p>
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
