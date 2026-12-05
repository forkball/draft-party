<script lang="ts">
  import type { BallotFormat, Pick, PlayerColor } from "@draft/api";
  import { scoreLabel, tiebreakNote, voteCount } from "#lib/voting/ballot.ts";
  import WinnerTrophy from "./WinnerTrophy.svelte";

  let {
    pick,
    format,
    nameOf,
    colorOf = () => null,
    empty,
    live = false,
  }: {
    pick: Pick;
    format: BallotFormat;
    nameOf: (playerId: string) => string;
    /** The player's color, for the winner's trophy. `null` while names are hidden. */
    colorOf?: (playerId: string) => PlayerColor | null;
    /** Shown instead of the standings while the pick has no ballots, when set. */
    empty?: string;
    /**
     * Voting is still open: the order so far, with no winner, tiebreak or spend.
     * Spend only matters to break a tie in the final result.
     */
    live?: boolean;
  } = $props();

  const note = $derived(live ? null : tiebreakNote(pick));
</script>

<div class="flex flex-col gap-2">
  {#if empty && pick.ballots === 0}
    <p class="text-sm text-muted-foreground">{empty}</p>
  {:else}
    {#if note}<p class="text-sm text-muted-foreground">{note}</p>{/if}
    <ol class="flex flex-col divide-y" aria-label="Standings">
      {#each pick.standings as standing (standing.playerId)}
        {@const winner = !live && pick.winners.includes(standing.playerId)}
        <li class="flex items-center gap-3 py-2">
          {#if !live}
            <span class="flex size-5 shrink-0 items-center justify-center text-primary">
              {#if winner}<WinnerTrophy color={colorOf(standing.playerId)} />{/if}
            </span>
          {/if}
          <!-- What they spent goes under the name, not beside it, so a 12-character name fits
               on a phone instead of breaking mid-word. -->
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="[overflow-wrap:anywhere]" class:font-semibold={winner}>
              {nameOf(standing.playerId)}
            </span>
            {#if !live}
              <span class="text-xs text-muted-foreground tabular-nums">spent ${standing.spent}</span
              >
            {/if}
          </span>
          <span class="text-right text-sm tabular-nums">
            {scoreLabel(standing.score, format)}
          </span>
        </li>
      {/each}
    </ol>
    <p class="text-sm text-muted-foreground">
      {voteCount(pick.ballots)}{live ? " so far" : ""}
    </p>
  {/if}
</div>
