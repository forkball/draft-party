<script lang="ts">
  import type { Ballot, ResultsResponse } from "@draft/api";
  import { tick } from "svelte";
  import { resolve } from "$app/paths";
  import { errorMessage } from "#lib/errors.ts";
  import { authPage } from "#lib/session/return-room.ts";
  import { AUDIENCE_LABELS, VISIBILITY_LABELS } from "#lib/rooms/settings.ts";
  import { timeLeft, type VoteApi } from "#lib/voting/ballot.ts";
  import { voteShareText } from "#lib/voting/share.ts";
  import { VotePage } from "#lib/voting/vote-page.svelte.ts";
  import SaveDraftPrompt from "../account/SaveDraftPrompt.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import DraftSettings from "../rooms/DraftSettings.svelte";
  import Lineups from "../lineups/Lineups.svelte";
  import ShareButton from "../ui/ShareButton.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import * as Card from "../ui/card/index.ts";
  import OwnerVotingPanel from "./OwnerVotingPanel.svelte";
  import VoteFact from "./VoteFact.svelte";
  import VoteProgress from "./VoteProgress.svelte";
  import VoteBallot from "./VoteBallot.svelte";
  import PageHeading from "../ui/PageHeading.svelte";
  import Loading from "../ui/Loading.svelte";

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

  // svelte-ignore state_referenced_locally
  const page = new VotePage({ access, results: serverResults, api, clock, pollMs, livePollMs });
  $effect(() => page.start());

  const results = $derived(page.results);
  const ballot = $derived(page.ballot);
  const votes = $derived(page.votes);
  const voting = $derived(page.voting);
  const you = $derived(page.you);
  const closed = $derived(page.closed);
  const settled = $derived(page.settled);
  /** Filling in the ballot: the draft settings go next to it, where the lineups get ranked. */
  const ranking = $derived(page.ranking);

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
    page.abstained();
    void showCard();
  }

  function voted(cast: Ballot) {
    page.voted(cast);
    void showCard();
  }
</script>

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

<PageHeading>Vote on room {code}</PageHeading>

<!-- Lineups first while there's a ballot to fill in, so voters judge them before ranking; the standings or results first after. -->
{#if !settled}{@render lineups()}{/if}

{#if access === "not_finished"}
  <p>Voting opens when the draft ends.</p>
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if page.failure}
  <ErrorAlert message={errorMessage(page.failure)} />
{:else if !ballot || !voting || !you || !votes}
  <Loading label="Loading the vote…" spinner={false} />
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
            {VISIBILITY_LABELS[voting.visibility]} room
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
        <VoteFact title="Time left">
          <p class="text-xl font-semibold tabular-nums">{timeLeft(voting.closesAt, page.now)}</p>
        </VoteFact>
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
          candidates={page.candidates}
          lineupCount={ballot.lineups.length}
          submit={page.submit}
          onvoted={voted}
          abstain={page.abstain}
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
        <VoteProgress {page} />
      {/if}
    </Card.Content>
    <!-- After the vote (or abstaining), not before it, so the ballot comes first. -->
    {#if guest && you.voterKind === "player" && settled}
      <Card.Footer class="border-t">
        <SaveDraftPrompt {code} />
      </Card.Footer>
    {/if}
  </Card.Root>

  {#if page.isOwner && !closed}
    <OwnerVotingPanel
      {code}
      {voting}
      {shareUrl}
      update={api.update}
      close={api.close}
      onchange={(next) => page.votingChanged(next)}
      now={page.now}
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
