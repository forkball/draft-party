<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/utils.ts";

  let { color, class: className }: { color: PlayerColor | null; class?: string } = $props();
</script>

<!-- Filled with the winner's color, outlined in the text color so a light one like yellow
     still shows on a white card. Without a color (names hidden), the accent, as before. -->
{#if color}
  <TrophyIcon
    class={cn("size-4 shrink-0 text-foreground/70", className)}
    style="fill: {colorValue(color)}"
    data-color={color}
    aria-label="Winner"
  />
{:else}
  <TrophyIcon class={cn("size-4 shrink-0 text-primary", className)} aria-label="Winner" />
{/if}
