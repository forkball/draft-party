<script lang="ts">
  import type { Pick } from "@draft/api";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { ordinal, tiebreakNote, voteCount } from "#lib/voting/ballot.ts";

  // The final result of a ranked vote: the standings, with how many ballots put
  // each lineup in each place.
  let {
    pick,
    nameOf,
    yours = [],
  }: {
    pick: Pick;
    nameOf: (playerId: string) => string;
    /** Your ballot, best first, to highlight where you placed each lineup. */
    yours?: readonly string[];
  } = $props();

  const places = $derived(pick.standings.length);
  const note = $derived(tiebreakNote(pick, nameOf));
</script>

<div class="flex flex-col gap-2">
  <table class="w-full table-fixed text-sm tabular-nums" aria-label="Standings">
    <thead class="text-xs text-muted-foreground">
      <tr>
        <th scope="col" class="w-2/5 py-1 text-left font-medium">Lineup</th>
        {#each { length: places }, index (index)}
          <th scope="col" class="py-1 text-center font-medium">{ordinal(index + 1)}</th>
        {/each}
        <th scope="col" class="py-1 text-right font-medium">Points</th>
      </tr>
    </thead>
    <tbody class="divide-y">
      {#each pick.standings as standing (standing.playerId)}
        {@const winner = pick.winners.includes(standing.playerId)}
        {@const mine = yours.indexOf(standing.playerId)}
        <tr>
          <th scope="row" class="py-2 pr-2 text-left font-normal">
            <span class="flex items-center gap-1.5">
              {#if winner}
                <TrophyIcon class="size-4 shrink-0 text-primary" aria-label="Winner" />
              {/if}
              <span class="[overflow-wrap:anywhere]" class:font-semibold={winner}>
                {nameOf(standing.playerId)}
              </span>
            </span>
          </th>
          {#each standing.places as ballots, index (index)}
            <td class="py-1 text-center">
              {#if mine === index}
                <span
                  class="inline-flex min-w-7 justify-center rounded-md bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground"
                >
                  {ballots}<span class="sr-only">, including your vote</span>
                </span>
              {:else}
                <span class={ballots === 0 ? "text-muted-foreground" : ""}>{ballots}</span>
              {/if}
            </td>
          {/each}
          <td class="py-1 text-right font-medium" class:font-semibold={winner}>
            {standing.score}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="text-sm text-muted-foreground">
    {voteCount(pick.ballots)}{#if note}. {note}{/if}
  </p>
</div>
