<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { cn } from "./shadcn.ts";

  let {
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLHeadingElement> & { children: Snippet } = $props();
</script>

<h1 class={cn("text-2xl font-bold tracking-tight", className)} {...rest}>{@render children()}</h1>
