<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { Icon, type LucideIconNode } from "@lucide/svelte";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/utils.ts";

  let { color, class: className }: { color: PlayerColor | null; class?: string } = $props();

  // Lucide draws the stem and base as open lines, which a fill can't reach. So this is
  // Lucide's trophy with the shape those lines outline added first, unstroked: the fill
  // covers it and the lines stay on top. Its own module doesn't export its paths.
  const filledTrophy: LucideIconNode[] = [
    [
      "path",
      {
        d: "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2h10v-2a2 2 0 0 0-2-2 1 1 0 0 1-1-1v-2.34z",
        stroke: "none",
        "data-trophy-base": "",
      },
    ],
    ["path", { d: "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2" }],
    ["path", { d: "M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2" }],
    ["path", { d: "M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3" }],
    ["path", { d: "M4 22h16" }],
    ["path", { d: "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z" }],
    ["path", { d: "M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3" }],
  ];
</script>

<!-- Filled with the winner's color, outlined in the text color so a light one like yellow
     still shows on a white card. Without a color (names hidden), the accent, as before. -->
{#if color}
  <Icon
    iconNode={filledTrophy}
    class={cn("size-4 shrink-0 text-foreground/70", className)}
    style="fill: {colorValue(color)}"
    data-color={color}
    aria-label="Winner"
  />
{:else}
  <TrophyIcon class={cn("size-4 shrink-0 text-primary", className)} aria-label="Winner" />
{/if}
