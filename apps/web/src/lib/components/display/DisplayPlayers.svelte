<script lang="ts">
  import type { DraftArtists, DraftView, PlayerColor } from "@draft/api";
  import { LINEUP_SIZE } from "@draft/game";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import { money } from "#lib/format.ts";
  import { lineupOf, outOfLot } from "#lib/draft/view.ts";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import LineupEntry from "../lineups/LineupEntry.svelte";

  /**
   * Every player on a shared display, in draft order: their budget, what they're doing this lot,
   * and their whole lineup so far. A screen across the room has space for what a phone's strip
   * can only show as a bar.
   */
  let {
    view,
    artists,
    colors = {},
    dense = false,
  }: {
    view: DraftView;
    artists: DraftArtists;
    colors?: Readonly<Record<string, PlayerColor | null>>;
    /** Smaller lineups, so two rows of cards fit under the artist in a big room. */
    dense?: boolean;
  } = $props();

  const lot = $derived(view.lot);
  const highBidder = $derived(lot?.highBid?.playerId);
  const opener = $derived(lot?.phase === "opening" ? lot.openerId : undefined);
  // On a landscape screen, one row up to 4 players; a full room takes two rows of 4, and 5 or 6
  // two rows of 3.
  const columns = $derived(
    ["grid-cols-2", "grid-cols-2", "grid-cols-3", "grid-cols-4", "grid-cols-3", "grid-cols-3"][
      view.order.length - 1
    ] ?? "grid-cols-4",
  );
</script>

<!-- Two to a row on a portrait screen, too narrow for more. -->
<ol class={cn("grid gap-4", columns, "portrait:grid-cols-2")} aria-label="Players, in draft order">
  {#each view.order as playerId, rank (playerId)}
    {@const player = view.players[playerId]!}
    {@const color = colors[playerId] ?? null}
    {@const out = outOfLot(view, playerId)}
    {@const lineup = lineupOf(view, playerId)}
    <li
      class={cn(
        "flex min-w-0 flex-col rounded-xl border border-t-8 bg-card px-4 transition-opacity",
        dense ? "gap-0.5 pt-1 pb-2" : "gap-2 pt-2 pb-3",
        playerId === opener && "ring-2 ring-primary",
        playerId === highBidder && "ring-4",
        out && "opacity-55",
      )}
      style:border-top-color={colorValue(color)}
      style:--tw-ring-color={playerId === highBidder && color ? colorValue(color) : undefined}
    >
      <div class="flex min-w-0 items-baseline gap-2">
        <span class="font-mono text-sm text-muted-foreground tabular-nums">{rank + 1}</span>
        <span class={["truncate font-bold", dense ? "text-xl" : "text-2xl"]}>{player.name}</span>
        {#if playerId === highBidder}
          <CrownIcon
            class="size-6 shrink-0 self-center text-foreground/70"
            style={color ? `fill: ${colorValue(color)}` : undefined}
            aria-label="High bid"
          />
        {:else if playerId === opener}
          <span class="shrink-0 text-sm font-semibold tracking-wide text-primary uppercase"
            >Opening</span
          >
        {:else if out}
          <span class="shrink-0 text-sm font-semibold tracking-wide text-muted-foreground uppercase"
            >{out}</span
          >
        {/if}
        <span
          class={[
            "ml-auto shrink-0 font-mono font-semibold tabular-nums",
            dense ? "text-xl" : "text-2xl",
          ]}
        >
          {money(player.budget)}
        </span>
      </div>
      <ol
        class={cn("flex flex-col divide-y", dense ? "text-sm" : "text-lg")}
        aria-label="{player.name}'s lineup"
      >
        {#each lineup as entry (entry.artistId)}
          <li class={cn("flex min-w-0 items-center gap-2", dense ? "py-0.5" : "py-1.5")}>
            <LineupEntry compact tier={entry.tier} price={entry.price}>
              {artists[entry.artistId]?.name ?? "Unknown artist"}
            </LineupEntry>
          </li>
        {/each}
        {#each { length: LINEUP_SIZE - lineup.length }, i (i)}
          <li class={cn("text-muted-foreground/60 italic", dense ? "py-0.5" : "py-1.5")}>
            Open slot
          </li>
        {/each}
      </ol>
    </li>
  {/each}
</ol>
