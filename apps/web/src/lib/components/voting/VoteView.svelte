<script lang="ts">
  import type { Ballot, ResultsResponse } from "@draft/api";
  import { tick } from "svelte";
  import { resolve } from "$app/paths";
  import { errorMessage } from "#lib/errors.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { authPage } from "#lib/session/return-room.ts";
  import { AUDIENCE_LABELS, VISIBILITY_LABELS } from "#lib/rooms/settings.ts";
  import { timeLeft, type VoteApi } from "#lib/voting/ballot.ts";
  import { voteShareText } from "#lib/voting/share.ts";
  import { VotePage } from "#lib/voting/vote-page.svelte.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import SaveDraftPrompt from "../account/SaveDraftPrompt.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import DraftSettings from "../rooms/DraftSettings.svelte";
  import LineupArtists from "../lineups/LineupArtists.svelte";
  import Lineups from "../lineups/Lineups.svelte";
  import ShareButton from "../ui/ShareButton.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import * as Card from "../ui/card/index.ts";
  import LineupNameForm from "./LineupNameForm.svelte";
  import OwnerVotingPanel from "./OwnerVotingPanel.svelte";
  import GroupTitle from "../ui/GroupTitle.svelte";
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

  const results = $derived(page.shownResults);
  // The ballot says once it loads; before that, the lineups the server rendered with.
  const namingNow = $derived(page.voting ? page.naming : !!results?.naming);
  // The heading doesn't mention the vote while players name their festivals, or before the page can tell.
  const votingOpened = $derived(!!(page.voting ?? results) && !namingNow);
  const ballot = $derived(page.ballot);
  const votes = $derived(page.votes);
  const voting = $derived(page.voting);
  const you = $derived(page.you);
  const closed = $derived(page.closed);
  const settled = $derived(page.settled);
  /** Filling in the ballot: the draft settings go next to it, where the lineups get ranked. */
  const ranking = $derived(page.ranking);

  // Your lineup goes when naming ends, and the button that stops its sample with it.
  $effect(() => {
    if (page.canNameLineup) return () => samplePlayer.stop();
  });

  let cardHeading = $state<HTMLElement | null>(null);

  /**
   * The card is at the top, above the lineups a voter may have scrolled down to,
   * so the page goes back up to it, and focus moves with it for screen readers.
   */
  async function showCard() {
    await tick();
    window.scrollTo?.({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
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
  <!-- Outside the vote's loading state, so the server renders the lineups for search engines and no-JS readers.
       Not while the ballot is to fill in: it shows each lineup's artists, so the full list would only repeat them.
       Not while the players name theirs either: the festivals go up together when voting opens. -->
  {#if access !== "not_finished" && results && !ranking && !namingNow}
    <section class="flex flex-col gap-3" aria-labelledby="lineups-heading">
      <h2 id="lineups-heading" class="text-xl font-semibold">The lineups</h2>
      <!-- Waits for the ballot, so it doesn't show here and then jump into the ballot. -->
      {#if ballot}
        <DraftSettings genres={results.genres} decades={results.decades} budget={results.budget} />
      {/if}
      <Lineups players={results.players} />
    </section>
  {/if}
{/snippet}

<PageHeading>{votingOpened ? "Vote on room" : "Room"} {code}</PageHeading>

{#if access === "not_finished"}
  <p>Voting opens when the draft ends.</p>
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if page.failure}
  <ErrorAlert message={errorMessage(page.failure)} />
{:else if !ballot || !voting || !you || !votes}
  <Loading label="Loading the vote…" spinner={false} />
{:else if page.naming && !page.canNameLineup}
  <!-- Nothing to do until voting opens: one line, not a card. -->
  <p class="text-muted-foreground">
    The players are naming their festivals. Voting opens in
    <span class="font-semibold text-foreground tabular-nums"
      >{timeLeft(voting.opensAt, page.now)}</span
    >.
  </p>
{:else}
  <!-- One card for the whole vote: naming yours, the ballot, then the live standings, then the results. -->
  <Card.Root>
    <Card.Header>
      <Card.Title>
        <h2 bind:this={cardHeading} tabindex="-1" class="outline-none">
          {page.naming
            ? "Name your festival"
            : closed
              ? "Results"
              : settled && votes.tally
                ? "Live standings"
                : "Your vote"}
        </h2>
      </Card.Title>
      <!-- Who can vote, and the room's visibility, wait for the vote: naming only needs the clock. -->
      {#if !page.naming}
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
      {/if}
      {#if !closed}
        <!-- Beside the title, so the clock stands out without a row of its own. -->
        {#if page.naming}
          <Card.Action class="text-sm text-muted-foreground tabular-nums">
            {timeLeft(voting.opensAt, page.now)}
          </Card.Action>
        {:else}
          <Card.Action class="text-right">
            <GroupTitle as="p">Time left</GroupTitle>
            <p class="font-semibold tabular-nums">{timeLeft(voting.closesAt, page.now)}</p>
          </Card.Action>
        {/if}
      {/if}
    </Card.Header>
    <Card.Content class="flex flex-col gap-4">
      {#if page.canNameLineup && page.yourLineup}
        <!-- Before the vote: the name is the lineup's pitch, so it's fixed before anyone judges it. -->
        <LineupNameForm name={page.lineupNameOf(page.yourLineup)} save={page.nameLineup} />
        <!-- What you're naming. Only yours: the others' wait for voting to open. -->
        {@const artists = page.artistsOf(page.yourLineup)}
        {#if artists.length > 0}
          <section class="flex flex-col gap-3 border-t pt-4">
            <GroupTitle as="h3">Your lineup</GroupTitle>
            <LineupArtists lineup={artists} label="Your lineup" />
          </section>
        {/if}
      {:else if ranking && you.voterKind}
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
          own={page.yourLineup}
          ownLineup={page.yourBallotLineup}
          artistsOf={page.artistsOf}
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

  <!-- Sharing and the owner's controls wait for voting to open, so naming has the page to itself. -->
  {#if page.isOwner && !closed && !page.naming}
    <OwnerVotingPanel
      {voting}
      {shareUrl}
      update={api.update}
      close={api.close}
      onchange={(next) => page.votingChanged(next)}
      now={page.now}
    />
  {:else if !closed && !page.naming && voting.audience !== "players"}
    <!-- Anyone with the link can vote, so anyone here can pass it on. -->
    <div class="flex flex-wrap items-center gap-2">
      <ShareButton
        url={shareUrl}
        text={voteShareText(voting.audience)}
        label="Share the vote"
        variant="outline"
      />
    </div>
  {/if}
{/if}

<!-- After the vote, so the standings or the results are the first thing on the page. -->
{@render lineups()}
