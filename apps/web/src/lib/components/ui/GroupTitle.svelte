<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { cn } from "./shadcn.ts";

  /** The small capitals title over a group of settings or facts, as whichever element it labels. */
  let {
    as = "h3",
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> & {
    as?: "h2" | "h3" | "legend" | "p";
    children: Snippet;
  } = $props();
</script>

<svelte:element
  this={as}
  class={cn("text-xs font-semibold tracking-wide text-muted-foreground uppercase", className)}
  {...rest}
>
  {@render children()}
</svelte:element>
