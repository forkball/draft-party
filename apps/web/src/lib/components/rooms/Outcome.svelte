<script lang="ts">
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import type { Snippet } from "svelte";
  import { cn } from "../ui/shadcn.ts";

  /** How a room's vote went for the viewer, stressed with a trophy when they won. */
  let {
    won,
    class: className,
    children,
  }: { won: boolean; class?: string; children: Snippet } = $props();
</script>

<span class={cn(won && "font-semibold text-foreground", className)}>
  {#if won}<TrophyIcon
      class="mr-1 inline size-4 align-[-3px]"
      aria-hidden="true"
    />{/if}{@render children()}
</span>
