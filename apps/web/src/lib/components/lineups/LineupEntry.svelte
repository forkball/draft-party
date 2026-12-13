<script lang="ts">
  import { tierLabel } from "@draft/festival";
  import type { Snippet } from "svelte";
  import { money } from "#lib/format.ts";

  /**
   * The inside of one artist's row in a lineup: their tier, their name (`children`)
   * and what they cost. By default the tier sits under the name, so a long name gets
   * the row's width; `compact` puts the tier in a column first.
   */
  let {
    tier,
    price,
    compact = false,
    children,
  }: { tier: number; price: number; compact?: boolean; children: Snippet } = $props();
</script>

{#if compact}
  <span class="w-24 shrink-0 text-xs text-muted-foreground">{tierLabel(tier)}</span>
  <span class="flex-1 font-medium [overflow-wrap:anywhere]">{@render children()}</span>
{:else}
  <span class="flex min-w-0 flex-1 flex-col">
    {@render children()}
    <span class="text-xs text-muted-foreground">{tierLabel(tier)}</span>
  </span>
{/if}
<span class="font-mono text-sm tabular-nums">{money(price)}</span>
