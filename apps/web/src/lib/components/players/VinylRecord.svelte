<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";

  let { color, class: className }: { color: PlayerColor; class?: string } = $props();

  // Gradient IDs are global to the page, so each record needs its own.
  const uid = $props.id();
</script>

<!-- A vinyl record labelled in a player's color, for the color picker. SVG rather than CSS
     gradients: browsers antialias its circles, where a gradient's hard edges come out jagged. -->
<svg viewBox="0 0 32 32" class={cn("shrink-0", className)} aria-hidden="true">
  <defs>
    <linearGradient id="{uid}-sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.25" stop-color="white" stop-opacity="0" />
      <stop offset="0.4" stop-color="white" stop-opacity="0.22" />
      <stop offset="0.5" stop-color="white" stop-opacity="0" />
      <stop offset="0.6" stop-color="white" stop-opacity="0.12" />
      <stop offset="0.75" stop-color="white" stop-opacity="0" />
    </linearGradient>
  </defs>
  <circle cx="16" cy="16" r="16" fill="oklch(0.2 0 0)" />
  {#each [14, 12.5, 11] as r (r)}
    <circle
      cx="16"
      cy="16"
      {r}
      fill="none"
      stroke="white"
      stroke-opacity="0.08"
      stroke-width="0.4"
    />
  {/each}
  <circle cx="16" cy="16" r="16" fill="url(#{uid}-sheen)" />
  <circle cx="16" cy="16" r="7.5" style:fill={colorValue(color)} />
  <circle cx="16" cy="16" r="1.2" style:fill="var(--background)" />
  <!-- Keeps the black disc visible on a dark card. -->
  <circle
    cx="16"
    cy="16"
    r="15.6"
    fill="none"
    stroke="currentColor"
    stroke-opacity="0.15"
    stroke-width="0.8"
  />
</svg>
