<script lang="ts">
  import { Input } from "./ui/input/index.ts";
  import { Label } from "./ui/label/index.ts";
  import { cn } from "#lib/utils.ts";

  let {
    label,
    unit,
    unitBefore = false,
    min,
    max,
    value = $bindable(),
    class: className,
    inputClass,
  }: {
    label: string;
    /** Shown inside the input, so the label can stay short enough for half a phone screen. */
    unit: string;
    unitBefore?: boolean;
    min: number;
    max: number;
    value: number;
    class?: string;
    /** For the input's box, so a field alone on its row can keep the width of a paired one. */
    inputClass?: string;
  } = $props();

  const id = $props.id();
</script>

<div class={cn("flex min-w-0 flex-col gap-1.5", className)}>
  <Label for={id} class="block truncate leading-normal">{label}</Label>
  <div class={cn("relative flex items-center", inputClass)}>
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
      aria-hidden="true">{unit}</span
    >
  </div>
</div>
