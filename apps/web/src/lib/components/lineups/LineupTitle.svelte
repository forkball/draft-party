<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";

  /**
   * Who a lineup is: the name its player gave it, if any, over the player's name (or its
   * label while names are hidden), with their color. Unnamed, just the player.
   */
  let {
    displayName,
    lineupName,
    color = null,
  }: { displayName: string; lineupName: string | null; color?: PlayerColor | null } = $props();
</script>

{#if lineupName}
  <span class="flex min-w-0 flex-col">
    <span class="[overflow-wrap:anywhere]">{lineupName}</span>
    <span class="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
      <PlayerSwatch {color} class="size-2.5" /><span class="[overflow-wrap:anywhere]"
        >{displayName}</span
      >
    </span>
  </span>
{:else}
  <span class="flex min-w-0 items-center gap-2">
    <PlayerSwatch {color} /><span class="[overflow-wrap:anywhere]">{displayName}</span>
  </span>
{/if}
