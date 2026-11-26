<script lang="ts">
  import type { DraftView } from "@draft/api";
  import { LINEUP_SIZE } from "@draft/game";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import { scale } from "svelte/transition";
  import { cn } from "#lib/utils.ts";

  /** The most players whose cards get two lines. */
  const COMPACT_AFTER = 4;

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
  // Past 4 players, two-line cards push the bid buttons off a small phone's screen.
  const compact = $derived(view.order.length > COMPACT_AFTER);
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
        "flex min-w-0 flex-col rounded-md border bg-card px-2 text-xs text-card-foreground transition-opacity",
        compact ? "gap-1 pt-1 pb-1.5" : "gap-0.5 py-1.5",
        // The label or the crown says which: the ring only says who to watch.
        (playerId === opener || playerId === highBidder) && "ring-1 ring-primary",
        out && "opacity-55",
      )}
    >
      <div class="flex h-5 min-w-0 items-center gap-1.5">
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
        <!-- A compact card has no room for the word: the grey dot says it. -->
        {#if away && !compact}
          <span class="shrink-0 text-muted-foreground" aria-hidden="true">Away</span>
        {/if}
        {#if playerId === opener}
          <!-- First to go on this artist. -->
          <span
            class="ml-auto shrink-0 text-[10px] font-semibold tracking-wide text-primary uppercase"
            >Opener</span
          >
        {/if}
        {#if playerId === highBidder}
          <CrownIcon class="ml-auto size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span class="sr-only">, high bid</span>
        {/if}
        {#if compact}
          <!-- Why they're out matters more this lot than their budget, which is back after it. -->
          <span class={cn("shrink-0", playerId !== opener && playerId !== highBidder && "ml-auto")}>
            {#if out}
              <span class="text-[11px] text-muted-foreground">{out}</span>
              <span class="sr-only">, ${player.budget}</span>
            {:else}
              {@render budget(player.budget)}
            {/if}
          </span>
        {/if}
      </div>
      {#if compact}
        <span class="flex gap-0.5" aria-hidden="true">
          {#each { length: LINEUP_SIZE }, i (i)}
            <span
              class={cn(
                "h-0.5 flex-1 rounded-full",
                i < player.lineup.length ? "bg-primary" : "bg-muted-foreground/25",
              )}
            ></span>
          {/each}
        </span>
      {:else}
        <!-- A fixed height, so the card is the same size whatever its second line holds. -->
        <div class="flex h-5 min-w-0 items-center gap-1.5">
          {@render budget(player.budget)}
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
        </div>
      {/if}
      <span class="sr-only">{player.lineup.length}/{LINEUP_SIZE} artists</span>
    </li>
  {/each}
</ol>

{#snippet budget(amount: number)}
  {#key amount}
    <span
      class="inline-block font-mono font-semibold tabular-nums"
      in:scale={{ start: 1.5, duration: reduceMotion ? 0 : 400 }}>${amount}</span
    >
  {/key}
{/snippet}
