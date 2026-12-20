<script lang="ts">
  import type { VotePage } from "#lib/voting/vote-page.svelte.ts";
  import { voteCount } from "#lib/voting/ballot.ts";
  import Loading from "../ui/Loading.svelte";
  import PlaceBreakdown from "./PlaceBreakdown.svelte";
  import VoteFact from "./VoteFact.svelte";

  /** The vote card once you've nothing left to do: your vote, then the standings or the results. */
  let { page }: { page: VotePage } = $props();
  const { nameOf, lineupNameOf, colorOf } = $derived(page);
</script>

<!-- A ballot shows as circles in the standings, so only what has no circle to show gets a box. -->
{#if page.you && !page.closed && !page.you.ballot && (page.you.opponentConceded || page.you.abstained)}
  <VoteFact title="Your vote">
    {#if page.you.opponentConceded}
      <p class="text-sm">
        {nameOf(page.you.candidates[0] ?? "")} conceded to you, so there's nothing left for you to vote
        on.
      </p>
    {:else}
      <p class="text-xl font-semibold">You abstained.</p>
    {/if}
  </VoteFact>
{/if}
{#if page.votes?.tally && page.voting}
  {#if !page.closed && page.votes.tally.ballots === 0}
    <p class="text-sm text-muted-foreground">No votes yet.</p>
  {:else}
    <PlaceBreakdown
      pick={page.votes.tally}
      format={page.voting.format}
      {nameOf}
      {lineupNameOf}
      {colorOf}
      yours={page.yourMarks}
      yourColor={page.yourColor}
      live={!page.closed}
    />
  {/if}
{:else if page.closed}
  <Loading label="Loading the results…" spinner={false} />
{:else}
  <VoteFact title="Votes in">
    <p class="text-xl font-semibold">{voteCount(page.ballotCount)} so far</p>
    <p class="text-sm text-muted-foreground">The results show here when voting closes.</p>
  </VoteFact>
{/if}
