<script lang="ts">
  import type { Pick } from "@draft/api";
  import { hasShortBallots, ordinal, pointsFor } from "#lib/voting/ballot.ts";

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
  const yourPlace = (playerId: string) => yours.indexOf(playerId);
  const note = $derived(
    hasShortBallots(pick)
      ? `Players don't rank their own lineup, so their 1st choice gets ${pointsFor(0, places - 1)} points, not ${pointsFor(0, places)}.`
      : null,
  );
</script>

<div class="flex flex-col gap-2">
  <h3 class="text-sm font-semibold">How the votes placed them</h3>
  <table class="w-full table-fixed text-sm tabular-nums">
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
        {@const mine = yourPlace(standing.playerId)}
        <tr>
          <th scope="row" class="py-2 pr-2 text-left font-normal [overflow-wrap:anywhere]">
            {nameOf(standing.playerId)}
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
          <td class="py-1 text-right font-medium">{standing.score}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="text-xs text-muted-foreground">
    Each number is how many people put that lineup in that place.
    {#if yours.length > 0}Your vote is highlighted.{/if}
    {#if note}{note}{/if}
  </p>
</div>
