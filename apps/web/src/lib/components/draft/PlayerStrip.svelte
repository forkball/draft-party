<script lang="ts">
  import type { DraftView } from "@draft/api";
  import { LINEUP_SIZE } from "@draft/game";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import { cn } from "#lib/utils.ts";
  import { Badge } from "../ui/badge/index.ts";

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

  const opener = $derived(view.lot?.openerId);
  const highBidder = $derived(view.lot?.highBid?.playerId);
</script>

<!-- In draft order, which is the order openers take turns in. -->
<ol class="grid grid-cols-2 gap-1.5" aria-label="Players, in draft order">
  {#each view.order as playerId (playerId)}
    {@const player = view.players[playerId]!}
    <li
      class={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-md border bg-card px-2 py-1.5 text-xs text-card-foreground",
        playerId === you && "border-primary/50",
        playerId === highBidder && "ring-2 ring-primary",
      )}
    >
      <div class="flex min-w-0 items-center gap-1.5">
        {#if online}
          <span
            class={cn(
              "size-1.5 shrink-0 rounded-full bg-border",
              online.has(playerId) && "bg-online",
            )}
            title={online.has(playerId) ? "Online" : "Offline"}
          ></span>
          <span class="sr-only">{online.has(playerId) ? "Online" : "Offline"},</span>
        {/if}
        <span class="truncate text-sm font-medium">
          {player.name}{#if playerId === you}&nbsp;<span class="text-muted-foreground">(you)</span
            >{/if}
        </span>
        {#if playerId === highBidder}
          <CrownIcon class="ml-auto size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span class="sr-only">, high bid</span>
        {/if}
      </div>
      <!-- A fixed height, so the card is the same size with or without the Opener pill. -->
      <div class="flex h-5 items-center gap-1.5">
        <span class="font-mono font-semibold tabular-nums">${player.budget}</span>
        <span class="text-muted-foreground tabular-nums">
          {player.lineup.length}/{LINEUP_SIZE}<span class="sr-only"> artists</span>
        </span>
        {#if playerId === opener}<Badge variant="outline" class="ml-auto px-1.5 py-0 text-[10px]"
            >Opener</Badge
          >{/if}
      </div>
    </li>
  {/each}
</ol>
