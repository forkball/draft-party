<script lang="ts">
  import { Input } from "./input/index.ts";
  import { Label } from "./label/index.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";

  let {
    label,
    unit,
    unitOne = unit,
    unitBefore = false,
    min,
    max,
    value = $bindable(),
  }: {
    label: string;
    /** Shown inside the input, so the label can stay short enough for half a phone screen. */
    unit: string;
    /** The unit beside a value of 1, for one that isn't the same as the plural. */
    unitOne?: string;
    unitBefore?: boolean;
    min: number;
    max: number;
    value: number;
  } = $props();

  const id = $props.id();
</script>

<div class="flex min-w-0 flex-col gap-1.5">
  <Label for={id} class="block truncate leading-normal">{label}</Label>
  <div class="relative flex items-center">
    <Input
      {id}
      type="number"
      inputmode="numeric"
      required
      {min}
      {max}
      bind:value
      class={cn(
        "h-10 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        unitBefore ? "pl-7" : "pr-14",
      )}
    />
    <span
      class={cn(
        "pointer-events-none absolute text-sm text-muted-foreground",
        unitBefore ? "left-3" : "right-3",
      )}
      aria-hidden="true">{value === 1 ? unitOne : unit}</span
    >
  </div>
</div>
