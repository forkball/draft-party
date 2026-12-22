<script lang="ts">
  import { errorMessage } from "#lib/errors.ts";
  import { timeLeft, voteCount, type VoteApi } from "#lib/voting/ballot.ts";
  import { VotePage } from "#lib/voting/vote-page.svelte.ts";
  import OwnerVotingPanel from "../voting/OwnerVotingPanel.svelte";
  import VoteProgress from "../voting/VoteProgress.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import Loading from "../ui/Loading.svelte";
  import * as Card from "../ui/card/index.ts";

  /**
   * The vote on a shared display: while the players name their festivals, when voting opens;
   * then where to vote, the time left and how many ballots are in; then the results. It never
   * shows a ballot: people vote on their own phones. It sees what anyone with the link does,
   * so the standings wait for voting to close. The room owner, as when they host from here,
   * also gets their controls: sharing the vote and ending it early.
   */
  let { api, voteUrl, clock }: { api: VoteApi; voteUrl: string; clock?: () => number } = $props();

  // svelte-ignore state_referenced_locally
  const page = new VotePage({
    access: "players_only",
    results: null,
    api,
    ...(clock && { clock }),
  });
  $effect(() => page.start());

  const heading = $derived.by(() => {
    // Naming or voting: the page can't tell until the ballot loads.
    if (!page.voting) return "The draft is over";
    if (page.closed) return "The results";
    return page.naming ? "Name your festivals" : "Vote on your phones";
  });
</script>

<Card.Root class="mx-auto my-auto w-full max-w-4xl">
  <Card.Header>
    <Card.Title>
      <h2 class="text-6xl font-bold">
        {heading}
      </h2>
    </Card.Title>
  </Card.Header>
  <Card.Content class="flex flex-col gap-6 text-2xl">
    {#if page.failure}
      <ErrorAlert message={errorMessage(page.failure)} />
    {:else if !page.voting}
      <Loading label="Loading the vote…" spinner={false} />
    {:else}
      {#if page.closed}
        <VoteProgress {page} />
      {:else if page.naming}
        <p>Players: name your festival on your phone, or skip it.</p>
        <div>
          <p class="text-muted-foreground">Voting opens in</p>
          <p class="text-7xl font-black tabular-nums">
            {timeLeft(page.voting.opensAt, page.now)}
          </p>
        </div>
      {:else}
        <p class="text-4xl font-semibold break-all">{voteUrl}</p>
        <div class="grid grid-cols-2 gap-6">
          <div role="status">
            <p class="text-muted-foreground">Votes in</p>
            <p class="text-7xl font-black tabular-nums">{voteCount(page.ballotCount)}</p>
          </div>
          <div>
            <p class="text-muted-foreground">Voting closes in</p>
            <p class="text-7xl font-black tabular-nums">
              {timeLeft(page.voting.closesAt, page.now)}
            </p>
          </div>
        </div>
        <p class="text-muted-foreground">The results show here when voting closes.</p>
      {/if}
    {/if}
  </Card.Content>
</Card.Root>

{#if page.isOwner && page.voting && !page.closed && !page.naming}
  <div class="mx-auto w-full max-w-4xl">
    <OwnerVotingPanel
      voting={page.voting}
      shareUrl={voteUrl}
      update={api.update}
      close={api.close}
      onchange={(next) => page.votingChanged(next)}
      now={page.now}
    />
  </div>
{/if}
