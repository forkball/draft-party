<script lang="ts">
  import type { BallotFormat, Pick, PlayerColor } from "@draft/api";
  import { ballotSize } from "@draft/game";
  import { money, ordinal } from "#lib/format.ts";
  import { colorMarkStyle } from "#lib/players/colors.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { tiebreakNote } from "#lib/voting/ballot.ts";
  import LineupTitle from "../lineups/LineupTitle.svelte";
  import WinnerTrophy from "./WinnerTrophy.svelte";

  // The standings, with how many ballots put each lineup in each place on a
  // ranked or top-picks vote, or its votes on a head-to-head one. While voting is open
  // (`live`) it's the order so far, with no winner, tiebreak or spend: spend
  // only matters to break a tie in the final result.
  let {
    pick,
    format,
    nameOf,
    lineupNameOf = () => null,
    colorOf = () => null,
    yours = [],
    yourColor = null,
    live = false,
  }: {
    pick: Pick;
    format: BallotFormat;
    nameOf: (playerId: string) => string;
    /** The name the player gave their lineup, shown over theirs. */
    lineupNameOf?: (playerId: string) => string | null;
    /** The player's color, for the winner's trophy. `null` while names are hidden. */
    colorOf?: (playerId: string) => PlayerColor | null;
    /** Your ballot, best first, to highlight where you placed each lineup. `null` marks no lineup. */
    yours?: readonly (string | null)[];
    /** Your color, for the circles that mark your vote. The accent without one, as for the crowd. */
    yourColor?: PlayerColor | null;
    /** Voting is still open. */
    live?: boolean;
  } = $props();

  // A head-to-head ballot is one pick, not a ranking: its score is the votes, with no places.
  const byPlace = $derived(format !== "head_to_head");
  const places = $derived(byPlace ? ballotSize(format, pick.standings.length) : 0);
  const note = $derived(live ? null : tiebreakNote(pick));
  /** On a tie at the top, what the tied lineups spent decides it, so they show it. */
  const topScore = $derived(pick.standings[0]?.score);
  const showsSpend = (score: number) => !live && pick.tiebreak !== "none" && score === topScore;
  /** The circles marking your vote, and their key: in your color, or the accent. */
  const yourMark = $derived(
    yourColor
      ? { class: "", style: colorMarkStyle(yourColor) }
      : { class: "bg-primary text-primary-foreground", style: undefined },
  );
</script>

{#snippet count(value: number, mine: boolean)}
  {#if mine}
    <span
      class={cn(
        "inline-flex size-6 items-center justify-center rounded-full font-semibold",
        yourMark.class,
      )}
      style={yourMark.style}
      data-color={yourColor ?? undefined}
    >
      {value}<span class="sr-only">, including your vote</span>
    </span>
  {:else}
    <!-- The same box as the circle, so circled and plain numbers line up in a column. -->
    <span
      class="inline-flex size-6 items-center justify-center"
      class:text-muted-foreground={value === 0}>{value}</span
    >
  {/if}
{/snippet}

<div class="flex flex-col gap-2">
  {#if note}<p class="text-sm text-muted-foreground">{note}</p>{/if}
  <!-- About 5 places fit a phone. More scroll sideways under the names and points, which stay put. -->
  <div class="overflow-x-auto">
    <table class="w-max min-w-full text-sm tabular-nums" aria-label="Standings">
      <thead class="text-xs text-muted-foreground">
        <tr>
          <th
            scope="col"
            class="sticky left-0 z-10 w-full min-w-28 bg-card py-1 text-left font-medium"
          >
            Lineup
          </th>
          {#each { length: places }, index (index)}
            <th scope="col" class="min-w-9 py-1 text-center font-medium">{ordinal(index + 1)}</th>
          {/each}
          <th scope="col" class="sticky right-0 z-10 bg-card py-1 pl-3 text-right font-medium">
            {byPlace ? "Points" : "Votes"}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y">
        {#each pick.standings as standing (standing.playerId)}
          {@const winner = !live && pick.winners.includes(standing.playerId)}
          {@const mine = yours.indexOf(standing.playerId)}
          <tr>
            <th scope="row" class="sticky left-0 z-10 bg-card py-2 pr-2 text-left font-normal">
              <span class="flex items-center gap-1.5">
                {#if winner}
                  <WinnerTrophy color={colorOf(standing.playerId)} />
                {/if}
                <span class="flex flex-col">
                  <span class:font-semibold={winner}>
                    <LineupTitle
                      displayName={nameOf(standing.playerId)}
                      lineupName={lineupNameOf(standing.playerId)}
                    />
                  </span>
                  {#if showsSpend(standing.score)}
                    <span class="text-xs text-muted-foreground">{money(standing.spent)} spent</span>
                  {/if}
                </span>
              </span>
            </th>
            {#each standing.places.slice(0, places) as ballots, index (index)}
              <td class="py-1 text-center">{@render count(ballots, mine === index)}</td>
            {/each}
            <td
              class="sticky right-0 z-10 bg-card py-1 pl-3 text-right font-medium"
              class:font-semibold={winner}
            >
              {#if byPlace}{standing.score}{:else}{@render count(standing.score, mine === 0)}{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <div class="flex flex-col items-start gap-2 text-sm text-muted-foreground">
    <!-- No vote count: every ballot puts one lineup 1st, or picks one, so the table adds up to it. -->
    {#if yours.length > 0}
      <!-- Screen readers hear "including your vote" in the cells, so the key is for sighted readers. -->
      <p class="flex items-center gap-1.5 rounded-lg border px-2.5 py-1" aria-hidden="true">
        <span class={cn("size-3 rounded-full", yourMark.class)} style={yourMark.style}></span>
        Your vote
      </p>
    {/if}
  </div>
</div>
