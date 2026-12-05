<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { colorValue } from "#lib/players/colors.ts";
  import { cn } from "#lib/utils.ts";

  let { color, class: className }: { color: PlayerColor | null; class?: string } = $props();
</script>

<!-- A small record, labelled in the player's color. Next to a name, which already says who: the
     color is a quicker way to spot them, not a second label. Nothing while names are hidden. The
     ring keeps the black disc visible on dark cards. -->
{#if color}
  <span
    class={cn(
      "record record-small inline-block size-3 shrink-0 ring-1 ring-foreground/15",
      className,
    )}
    style:--record-label={colorValue(color)}
    data-color={color}
    aria-hidden="true"
  ></span>
{/if}
