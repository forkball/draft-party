<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { badgeVariants } from "./badge/index.ts";
  import { cn } from "./shadcn.ts";

  /**
   * Labels as small outline chips, quieter than buttons. `empty` shows when there
   * are none. With `shrink`, the chips stay on one line and truncate, and `more`
   * counts the labels left out.
   */
  let {
    labels,
    empty,
    more = 0,
    shrink = false,
    ref = $bindable(),
    class: className,
    ...rest
  }: Omit<HTMLAttributes<HTMLUListElement>, "children"> & {
    labels: readonly string[];
    empty?: string;
    more?: number;
    shrink?: boolean;
    ref?: HTMLUListElement;
  } = $props();

  const chip = $derived(
    badgeVariants({
      variant: "outline",
      class: shrink ? "min-w-0 shrink text-muted-foreground" : undefined,
    }),
  );
</script>

{#snippet item(label: string)}
  <li class={chip}>
    {#if shrink}<span class="truncate" data-label>{label}</span>{:else}{label}{/if}
  </li>
{/snippet}

<ul
  bind:this={ref}
  class={cn("flex", shrink ? "min-w-0 gap-1" : "flex-wrap gap-1.5", className)}
  {...rest}
>
  {#each labels as label (label)}
    {@render item(label)}
  {:else}
    {#if empty}{@render item(empty)}{/if}
  {/each}
  {#if more > 0}
    <li class={cn(chip, "shrink-0")}>+{more}</li>
  {/if}
</ul>
