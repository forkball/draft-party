<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import { cn } from "./shadcn.ts";

  /** A checkbox with its label beside it. */
  let {
    checked = $bindable(false),
    class: className,
    children,
    ...rest
  }: Omit<HTMLInputAttributes, "type" | "children"> & { children: Snippet } = $props();
</script>

<label class={cn("flex items-center gap-2 text-sm", className)}>
  <input type="checkbox" class="size-4 accent-primary" bind:checked {...rest} />
  {@render children()}
</label>
