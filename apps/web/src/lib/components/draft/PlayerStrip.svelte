<script lang="ts">
  import type { DraftView } from "@draft/api";
  import { LINEUP_SIZE } from "@draft/game";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import { scale } from "svelte/transition";
  import { cn } from "#lib/utils.ts";

  let {
    view,
    you,
    online,
  }: {
    view: DraftView;
    you: string;
    /** Who's connected, when it's known. */
    online?: ReadonlySet<string>;
  } = $props();

  const lot = $derived(view.lot);
  const highBidder = $derived(lot?.highBid?.playerId);
  // The opener only matters until the opening offer is made.
  const opener = $derived(lot?.phase === "opening" ? lot.openerId : undefined);

  /** Why a player is out of the current lot, if they are. */
  function outOfLot(playerId: string): string | undefined {
    const player = view.players[playerId]!;
    if (player.lineup.length >= LINEUP_SIZE) return "Full";
    if (!lot || playerId === highBidder) return undefined;
    if (lot.folded.includes(playerId)) return "Folded";
    if (lot.passed.includes(playerId)) return "Passed";
    if (lot.phase === "opening" && lot.skipped.includes(playerId)) return "Skipped";
    if (lot.highBid && player.budget <= lot.highBid.amount) return "Can't afford";
    return undefined;
  }

  // A budget pops when it changes, unless the player prefers less motion.
  const reduceMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
</script>

<!-- In draft order, which is the order openers take turns in. -->
<ol class="grid grid-cols-2 gap-1.5" aria-label="Players, in draft order">
  {#each view.order as playerId (playerId)}
    {@const player = view.players[playerId]!}
    {@const out = outOfLot(playerId)}
    {@const away = online && !online.has(playerId)}
    <li
      class={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-md border bg-card px-2 py-1.5 text-xs text-card-foreground transition-opacity",
        playerId === you && "border-primary/50",
        playerId === highBidder && "ring-2 ring-primary",
        out && "opacity-55",
      )}
    >
      <div class="flex min-w-0 items-center gap-1.5">
        {#if online}
          <!-- Only an absence is worth a mark: everyone else is simply there. -->
          <span class="sr-only">{away ? "Offline" : "Online"},</span>
          {#if away}
            <span class="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true"
            ></span>
          {/if}
        {/if}
        <span class="truncate text-sm font-medium">
          {player.name}{#if playerId === you}<span class="sr-only"> (you)</span>{/if}
        </span>
        {#if away}<span class="shrink-0 text-muted-foreground" aria-hidden="true">Away</span>{/if}
        {#if playerId === opener}
          <!-- First to go on this artist. -->
          <span
            class="ml-auto grid size-4 shrink-0 place-items-center rounded-full border border-muted-foreground/60 text-[10px] leading-none font-bold text-muted-foreground"
            aria-hidden="true">1</span
          >
          <span class="sr-only">, opener</span>
        {/if}
        {#if playerId === highBidder}
          <CrownIcon class="ml-auto size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span class="sr-only">, high bid</span>
        {/if}
      </div>
      <!-- A fixed height, so the card is the same size whatever its second line holds. -->
      <div class="flex h-5 min-w-0 items-center gap-1.5">
        {#key player.budget}
          <span
            class="inline-block font-mono font-semibold tabular-nums"
            in:scale={{ start: 1.5, duration: reduceMotion ? 0 : 400 }}>${player.budget}</span
          >
        {/key}
        {#if out}
          <span class="min-w-0 truncate text-[11px] text-muted-foreground">{out}</span>
        {/if}
        <span class="ml-auto flex shrink-0 gap-0.5" aria-hidden="true">
          {#each { length: LINEUP_SIZE }, i (i)}
            <span
              class={cn(
                "size-1.5 rounded-full",
                i < player.lineup.length ? "bg-primary" : "bg-muted-foreground/25",
              )}
            ></span>
          {/each}
        </span>
        <span class="sr-only">{player.lineup.length}/{LINEUP_SIZE} artists</span>
      </div>
    </li>
  {/each}
</ol>
