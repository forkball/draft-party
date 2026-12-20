<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Ballot, BallotFormat, BallotLineup, ResultsEntry, VoterKind } from "@draft/api";
  import { TOP_PICKS } from "@draft/game";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import HeadToHeadBallot from "./HeadToHeadBallot.svelte";
  import RankedBallot from "./RankedBallot.svelte";
  import TopPicksBallot from "./TopPicksBallot.svelte";

  let {
    format,
    voterKind,
    candidates,
    own = null,
    ownLineup = null,
    artistsOf,
    submit,
    onvoted,
    abstain,
    onabstained,
  }: {
    format: BallotFormat;
    voterKind: VoterKind;
    /** The lineups on this voter's ballot: on a ranked one, their own too. */
    candidates: BallotLineup[];
    /** Your own lineup, as a player. Its place on a ranked ballot scores nothing. */
    own?: string | null;
    /** Your own lineup's name and color, shown beside your opponent's when you could concede. */
    ownLineup?: BallotLineup | null;
    /** A lineup's artists, shown on the ballot. */
    artistsOf?: (playerId: string) => ResultsEntry[];
    /** Casts the ballot: player IDs, best first. */
    submit: (ranking: string[]) => Promise<Ballot>;
    onvoted: (ballot: Ballot) => void;
    /** Players only: says they won't vote. Final, so it's confirmed like a vote. */
    abstain?: () => Promise<void>;
    onabstained?: () => void;
  } = $props();

  // A ranked ballot starts in the order the lineups were drafted. The order is the voter's,
  // and each lineup is read from the ballot as it is now, so a festival named since shows.
  // svelte-ignore state_referenced_locally
  let order = $state(candidates.map((lineup) => lineup.playerId));
  // The candidates are fixed for the voter: only their details change.
  const lineupOf = (playerId: string) => candidates.find((lineup) => lineup.playerId === playerId)!;
  /** The head-to-head pick: empty until one is chosen. */
  let pick = $state("");
  /** The top picks so far, best first. */
  let picks = $state<string[]>([]);
  let step = $state<"choose" | "confirm" | "abstain">("choose");
  let submitting = $state(false);
  let failure = $state<unknown>(null);

  // A player in a 2-player room has one choice: concede to their opponent.
  const concession = $derived(
    format === "head_to_head" && voterKind === "player" ? candidates[0] : undefined,
  );
  const chosen = $derived.by(() => {
    if (format === "ranked") return order;
    if (format === "top_picks") return picks;
    return pick ? [pick] : [];
  });
  const nameOf = (playerId: string) => {
    const name = candidates.find((lineup) => lineup.playerId === playerId)?.displayName ?? "";
    return playerId === own ? `${name} (you)` : name;
  };

  async function confirm() {
    submitting = true;
    failure = null;
    try {
      if (step === "abstain") {
        await abstain!();
        onabstained?.();
      } else {
        onvoted(await submit(chosen));
      }
    } catch (error) {
      failure = error;
      submitting = false;
    }
  }
</script>

{#snippet confirmStep(label: string, title: string, body: Snippet, action: string)}
  <div class="flex flex-col gap-2 rounded-lg bg-muted p-3" role="group" aria-label={label}>
    <p class="font-semibold">{title}</p>
    <p class="text-sm">{@render body()}</p>
  </div>
  {#if failure}<ErrorAlert message={errorMessage(failure)} />{/if}
  <div class="grid grid-cols-2 gap-3">
    <Button variant="secondary" size="lg" disabled={submitting} onclick={() => (step = "choose")}>
      Go back
    </Button>
    <Button size="lg" disabled={submitting} onclick={confirm}>{action}</Button>
  </div>
{/snippet}

<div class="flex flex-col gap-4">
  <!-- A ranked ballot needs no instructions: each row shows its points, and its handle says how to move it.
       A top-picks ballot says what to do above its rows, and a head-to-head one here. -->
  {#if format === "head_to_head"}
    <p class="text-sm text-muted-foreground">
      {#if concession}
        Voting is optional. If you think {concession.displayName}'s lineup beats yours, you can
        concede.
      {:else}
        Pick the better lineup.
      {/if}
    </p>
  {/if}
  {#if step === "choose"}
    {#if concession}
      <HeadToHeadBallot bind:pick candidates={[concession]} yours={ownLineup} {artistsOf} />
      <Button
        size="lg"
        class="h-12 w-full text-base"
        onclick={() => {
          pick = concession.playerId;
          step = "confirm";
        }}
      >
        Concede to {concession.displayName}?
      </Button>
    {:else if format === "head_to_head"}
      <HeadToHeadBallot bind:pick {candidates} {artistsOf} />
      <Button
        size="lg"
        class="h-12 w-full text-base"
        disabled={!pick}
        onclick={() => (step = "confirm")}
      >
        Vote
      </Button>
    {:else if format === "top_picks"}
      <TopPicksBallot bind:picks {candidates} {artistsOf} />
      <Button
        size="lg"
        class="h-12 w-full text-base"
        disabled={picks.length < TOP_PICKS}
        onclick={() => (step = "confirm")}
      >
        Vote
      </Button>
    {:else}
      <RankedBallot
        bind:ranking={
          () => order.map(lineupOf), (ranked) => (order = ranked.map((lineup) => lineup.playerId))
        }
        {own}
        {artistsOf}
      />
      <Button size="lg" class="h-12 w-full text-base" onclick={() => (step = "confirm")}>
        Vote
      </Button>
    {/if}
    {#if abstain && voterKind === "player"}
      <Button variant="ghost" class="self-center" onclick={() => (step = "abstain")}>
        Abstain
      </Button>
    {/if}
  {:else if step === "abstain"}
    {#snippet abstainBody()}
      You won't vote in this room, and you can't change your mind. You'll see the live standings.
    {/snippet}
    {@render confirmStep(
      "Confirm abstaining",
      "Abstaining is final.",
      abstainBody,
      submitting ? "Abstaining…" : "Confirm",
    )}
  {:else}
    {#snippet voteBody()}
      {#if format !== "head_to_head"}
        {format === "ranked" ? "Your ranking" : `Your top ${TOP_PICKS}`}:
        {chosen.map((id, i) => `${i + 1}. ${nameOf(id)}`).join(", ")}.
      {:else if concession}
        You're conceding to {concession.displayName}.
      {:else}
        You're voting for {nameOf(chosen[0]!)}.
      {/if}
      Once it's in, you can't change or take back your vote.
    {/snippet}
    {@render confirmStep(
      "Confirm your vote",
      "Votes are final.",
      voteBody,
      submitting ? "Voting…" : "Confirm vote",
    )}
  {/if}
</div>
