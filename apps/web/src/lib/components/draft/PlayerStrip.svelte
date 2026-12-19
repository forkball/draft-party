<script lang="ts">
  import type { DraftView, PlayerColor } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { LINEUP_SIZE } from "@draft/game";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import { scale } from "svelte/transition";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { colorValue } from "#lib/players/colors.ts";

  let {
    view,
    you,
    online,
    colors = {},
  }: {
    view: DraftView;
    you: string;
    /** Who's connected, when it's known. */
    online?: ReadonlySet<string>;
    /** Each player's color, by player ID, for their lineup bar. The accent without one. */
    colors?: Readonly<Record<string, PlayerColor | null>>;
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
    if (lot.passed.includes(playerId)) return "Passed";
    if (lot.skipped.includes(playerId)) return "Skipped";
    if (lot.highBid && player.budget <= lot.highBid.amount) return "Can't afford";
    return undefined;
  }

  // A budget pops when it changes, unless the player prefers less motion.
  const reduceMotion = prefersReducedMotion();
</script>

<!-- In draft order, which is the order openers take turns in.
     One line a card, so even a full room leaves the bid buttons on a small phone's screen. -->
<ol class="grid grid-cols-2 gap-1.5" aria-label="Players, in draft order">
  {#each view.order as playerId, rank (playerId)}
    {@const player = view.players[playerId]!}
    {@const out = outOfLot(playerId)}
    {@const away = online && !online.has(playerId)}
    {@const color = colors[playerId] ?? null}
    {@const ringColor = playerId === highBidder ? color : null}
    <li
      class={cn(
        "flex min-w-0 flex-col gap-1 rounded-md border bg-card px-2 pt-1 pb-1.5 text-xs text-card-foreground transition-opacity",
        // The label or the crown says which: the ring only says who to watch.
        (playerId === opener || playerId === highBidder) && "ring-1 ring-primary",
        // The high bidder's ring is in their color, a touch thicker so the color reads.
        ringColor && "ring-2",
        out && "opacity-55",
      )}
      style:--tw-ring-color={ringColor ? colorValue(ringColor) : undefined}
      data-ring-color={ringColor ?? undefined}
    >
      <div class="flex h-5 min-w-0 items-center gap-1.5">
        {#if online}
          <!-- Only an absence is worth a mark: everyone else is simply there. There's no room for the word. -->
          <span class="sr-only">{away ? "Offline" : "Online"},</span>
          {#if away}
            <span class="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true"
            ></span>
          {/if}
        {/if}
        <!-- Their place in the draft order, which is the order openers take turns in. -->
        <span class="w-3 shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums"
          >{rank + 1}</span
        >
        <span class="truncate text-sm font-medium">
          {player.name}{#if playerId === you}<span class="sr-only"> (you)</span>{/if}
        </span>
        {#if playerId === opener}
          <!-- First to go on this artist. -->
          <span
            class="ml-auto shrink-0 text-[10px] font-semibold tracking-wide text-primary uppercase"
            >Opener</span
          >
        {/if}
        {#if playerId === highBidder}
          <!-- Filled in their color like the ring, and outlined like the trophy, so yellow shows. -->
          <CrownIcon
            class={cn("ml-auto size-3.5 shrink-0", color ? "text-foreground/70" : "text-primary")}
            style={color ? `fill: ${colorValue(color)}` : undefined}
            data-crown-color={color ?? undefined}
            aria-hidden="true"
          />
          <span class="sr-only">, high bid</span>
        {/if}
        <!-- Why they're out matters more this lot than their budget, which is back after it. -->
        <span class={cn("shrink-0", playerId !== opener && playerId !== highBidder && "ml-auto")}>
          {#if out}
            <span class="text-[11px] text-muted-foreground">{out}</span>
            <span class="sr-only">, {money(player.budget)}</span>
          {:else}
            {#key player.budget}
              <span
                class="inline-block font-mono font-semibold tabular-nums"
                in:scale={{ start: 1.5, duration: reduceMotion ? 0 : 400 }}
                >{money(player.budget)}</span
              >
            {/key}
          {/if}
        </span>
      </div>
      <!-- Filled in the player's color: the bar is how to tell the cards apart at a glance. -->
      <span class="flex gap-0.5" aria-hidden="true" data-color={color}>
        {#each { length: LINEUP_SIZE }, i (i)}
          <span
            class="h-1 flex-1 rounded-full bg-muted-foreground/25"
            style:background-color={i < player.lineup.length ? colorValue(color) : undefined}
          ></span>
        {/each}
      </span>
      <span class="sr-only">{player.lineup.length}/{LINEUP_SIZE} artists</span>
    </li>
  {/each}
</ol>
