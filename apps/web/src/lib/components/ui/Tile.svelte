<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { cn } from "./shadcn.ts";

  /** A card-like row: a link when it has `href`, which highlights on hover, or a plain box. */
  let {
    href,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> & { href?: string; children: Snippet } = $props();
</script>

<svelte:element
  this={href ? "a" : "div"}
  {href}
  class={cn(
    "rounded-xl bg-card px-4 py-3 text-card-foreground shadow-xs ring-1 ring-foreground/10",
    href && "transition-colors hover:bg-muted hover:no-underline",
    className,
  )}
  {...rest}
>
  {@render children()}
</svelte:element>
