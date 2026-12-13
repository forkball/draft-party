<script lang="ts">
  import type { HTMLSelectAttributes } from "svelte/elements";
  import { cn } from "./shadcn.ts";

  /** The browser's own select, styled like `Input`, for short lists of plain options. */
  let { value = $bindable(), class: className, children, ...rest }: HTMLSelectAttributes = $props();
</script>

<select
  class={cn(
    "h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50",
    className,
  )}
  bind:value
  {...rest}
>
  {@render children?.()}
</select>
