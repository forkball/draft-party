<script lang="ts">
  import { errorMessage } from "#lib/errors.ts";
  import { timeLeft, type VoteApi } from "#lib/voting/ballot.ts";
  import { VotePage } from "#lib/voting/vote-page.svelte.ts";
  import VoteProgress from "../voting/VoteProgress.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import Loading from "../ui/Loading.svelte";
  import * as Card from "../ui/card/index.ts";

  /**
   * The vote on a shared display: where to vote, the time left and how many ballots are in,
   * then the results. It never shows a ballot: people vote on their own phones. It sees what
   * anyone with the link does, so the standings wait for voting to close.
   */
  let { api, voteUrl }: { api: VoteApi; voteUrl: string } = $props();

  // svelte-ignore state_referenced_locally
  const page = new VotePage({ access: "players_only", results: null, api });
  $effect(() => page.start());
</script>

<Card.Root class="mx-auto w-full max-w-3xl">
  <Card.Header>
    <Card.Title>
      <h2 class="text-4xl">{page.closed ? "The results" : "Vote on your phones"}</h2>
    </Card.Title>
  </Card.Header>
  <Card.Content class="flex flex-col gap-5 text-lg">
    {#if page.failure}
      <ErrorAlert message={errorMessage(page.failure)} />
    {:else if !page.voting}
      <Loading label="Loading the vote…" spinner={false} />
    {:else}
      {#if !page.closed}
        <p class="text-2xl font-semibold break-all">{voteUrl}</p>
        <p>
          Voting closes in
          <span class="font-semibold tabular-nums">{timeLeft(page.voting.closesAt, page.now)}</span>
        </p>
      {/if}
      <VoteProgress {page} />
    {/if}
  </Card.Content>
</Card.Root>
