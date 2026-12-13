<script lang="ts">
  import { PLAYER_COLORS, type PlayerColor } from "@draft/api";
  import CheckIcon from "@lucide/svelte/icons/check";
  import { RadioGroup } from "bits-ui";
  import { COLOR_NAMES, isPlayerColor } from "#lib/players/colors.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import VinylRecord from "./VinylRecord.svelte";

  let {
    value,
    onpick,
    takenBy = {},
    disabled = false,
    label,
  }: {
    /** The color picked, if any. */
    value: PlayerColor | null;
    onpick: (color: PlayerColor) => void;
    /** Colors other players have, with their names. They can't be picked. */
    takenBy?: Partial<Record<PlayerColor, string>>;
    disabled?: boolean;
    /** Shown above the colors, and names the group for screen readers. */
    label: string;
  } = $props();

  const labelId = $props.id();
</script>

<div class="flex w-full flex-col gap-2">
  <p id={labelId} class="text-sm font-medium">{label}</p>
  <RadioGroup.Root
    class="grid w-full max-w-sm grid-cols-8 gap-2"
    aria-labelledby={labelId}
    value={value ?? ""}
    onValueChange={(next) => isPlayerColor(next) && next !== value && onpick(next)}
    {disabled}
  >
    {#each PLAYER_COLORS as color (color)}
      {@const owner = takenBy[color]}
      <RadioGroup.Item
        value={color}
        disabled={owner !== undefined}
        aria-label={owner ? `${COLOR_NAMES[color]}, ${owner}'s` : COLOR_NAMES[color]}
        title={owner ? `${COLOR_NAMES[color]}: ${owner}'s` : COLOR_NAMES[color]}
        class={cn(
          "relative flex aspect-square w-full items-center justify-center rounded-full",
          "outline-offset-2 data-[state=checked]:outline-2 data-[state=checked]:outline-foreground",
          "focus-visible:outline-3 focus-visible:outline-ring",
          "disabled:cursor-not-allowed disabled:opacity-30",
        )}
      >
        {#snippet children({ checked })}
          <VinylRecord {color} class="absolute inset-0 size-full" />
          {#if checked}
            <!-- Over the label, where the spindle hole is. -->
            <CheckIcon
              class="relative size-3.5 text-white drop-shadow"
              strokeWidth={3}
              aria-hidden="true"
            />
          {/if}
        {/snippet}
      </RadioGroup.Item>
    {/each}
  </RadioGroup.Root>
</div>
