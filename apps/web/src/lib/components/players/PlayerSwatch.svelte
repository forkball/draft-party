<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";

  let { color, class: className }: { color: PlayerColor | null; class?: string } = $props();
</script>

<!-- Next to a name, which already says who: the color is a quicker way to spot them, not a
     second label. Nothing while names are hidden. The inset ring keeps light colors visible on cards. -->
{#if color}
  <span
    class={cn(
      "inline-block size-3 shrink-0 rounded-full ring-1 ring-foreground/15 ring-inset",
      className,
    )}
    style:background-color={colorValue(color)}
    data-color={color}
    aria-hidden="true"
  ></span>
{/if}
