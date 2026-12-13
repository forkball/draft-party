<script lang="ts" generics="T extends string | number">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { Button } from "./button/index.ts";
  import { cn } from "./shadcn.ts";

  /**
   * Buttons that each turn one value on or off, any number at once. `chip` makes
   * them small and round, for filters; `after` renders more after a label, like a count.
   */
  let {
    values,
    chosen,
    label,
    onpick,
    disabled = () => false,
    chip = false,
    after,
    class: className,
    ...rest
  }: Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
    values: readonly T[];
    chosen: readonly T[];
    label: (value: T) => string;
    onpick: (value: T) => void;
    disabled?: (value: T) => boolean;
    chip?: boolean;
    after?: Snippet<[value: T, on: boolean]>;
  } = $props();
</script>

<div class={cn("flex flex-wrap", chip ? "gap-1.5" : "gap-2", className)} role="group" {...rest}>
  {#each values as value (value)}
    {@const on = chosen.includes(value)}
    <Button
      type="button"
      size="sm"
      variant={on ? "default" : "outline"}
      class={chip ? "h-7 rounded-full px-2.5 text-xs" : undefined}
      aria-pressed={on}
      disabled={disabled(value)}
      onclick={() => onpick(value)}
    >
      {label(value)}
      {@render after?.(value, on)}
    </Button>
  {/each}
</div>
