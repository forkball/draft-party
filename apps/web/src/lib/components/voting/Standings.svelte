<script lang="ts">
  import type { BallotFormat, Pick } from "@draft/api";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { scoreLabel, tiebreakNote } from "#lib/voting/ballot.ts";

  let {
    title,
    pick,
    format,
    nameOf,
    empty,
    live = false,
  }: {
    /** "Players' pick" or "Crowd pick". */
    title: string;
    pick: Pick;
    format: BallotFormat;
    nameOf: (playerId: string) => string;
    /** Shown instead of the standings while the pick has no ballots, when set. */
    empty?: string;
    /**
     * Voting is still open: the order so far, with no winner, tiebreak or spend.
     * Spend only matters to break a tie in the final result.
     */
    live?: boolean;
  } = $props();

  const note = $derived(live ? null : tiebreakNote(pick, nameOf));
</script>

<section class="flex flex-col gap-2" aria-label={title}>
  <div class="flex items-baseline justify-between gap-3">
    <h3 class="font-medium">{title}</h3>
    {#if !(empty && pick.ballots === 0)}
      <span class="text-xs text-muted-foreground tabular-nums">
        {pick.ballots} ballot{pick.ballots === 1 ? "" : "s"}
      </span>
    {/if}
  </div>
  {#if empty && pick.ballots === 0}
    <p class="text-sm text-muted-foreground">{empty}</p>
  {:else}
    <ol class="flex flex-col divide-y" aria-label="{title} standings">
      {#each pick.standings as standing (standing.playerId)}
        {@const winner = !live && pick.winners.includes(standing.playerId)}
        <li class="flex items-center gap-3 py-2">
          {#if !live}
            <span class="flex size-5 shrink-0 items-center justify-center text-primary">
              {#if winner}<TrophyIcon class="size-4" aria-label="Winner" />{/if}
            </span>
          {/if}
          <span class="flex-1 [overflow-wrap:anywhere]" class:font-semibold={winner}>
            {nameOf(standing.playerId)}
          </span>
          {#if !live}
            <span class="text-xs text-muted-foreground tabular-nums">spent ${standing.spent}</span>
          {/if}
          <span class="text-right text-sm tabular-nums">
            {scoreLabel(standing.score, format)}
          </span>
        </li>
      {/each}
    </ol>
    {#if note}<p class="text-sm text-muted-foreground">{note}</p>{/if}
  {/if}
</section>
