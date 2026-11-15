<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import { AUDIENCE_OPTIONS, VISIBILITY_LABELS } from "#lib/settings.ts";
  import NumberField from "./NumberField.svelte";
  import { Label } from "./ui/label/index.ts";
  import * as RadioGroup from "./ui/radio-group/index.ts";
  import * as Select from "./ui/select/index.ts";

  let { settings = $bindable(), disabled = false }: { settings: RoomSettings; disabled?: boolean } =
    $props();

  const { budget, openTimeoutSec, bidTimeoutSec } = AUCTION_SETTINGS;
  const uid = $props.id();

  type Visibility = RoomSettings["visibility"];
  type Audience = RoomSettings["votingAudience"];
</script>

<!-- Paired fields share a row at every width, so their labels stay short and their units sit inside the inputs. -->
<fieldset class="flex min-w-0 flex-col gap-4" {disabled}>
  <legend class="sr-only">Room settings</legend>

  <div class="flex flex-col gap-2.5">
    <span id="{uid}-visibility" class="text-sm font-medium">Visibility</span>
    <RadioGroup.Root
      {disabled}
      class="flex gap-6"
      aria-labelledby="{uid}-visibility"
      bind:value={() => settings.visibility, (v) => (settings.visibility = v as Visibility)}
    >
      {#each Object.entries(VISIBILITY_LABELS) as [value, label] (value)}
        <div class="flex items-center gap-2">
          <RadioGroup.Item {value} id="{uid}-{value}" />
          <Label for="{uid}-{value}" class="font-normal">{label}</Label>
        </div>
      {/each}
    </RadioGroup.Root>
  </div>

  <div class="grid grid-cols-2 gap-3">
    <NumberField
      label="Budget per player"
      class="col-span-2"
      inputClass="w-[calc(50%-0.375rem)]"
      unit="$"
      unitBefore
      min={budget.min}
      max={budget.max}
      bind:value={settings.budget}
    />
  </div>

  <div class="grid grid-cols-2 gap-3">
    <NumberField
      label="Opening offer"
      unit="sec"
      min={openTimeoutSec.min}
      max={openTimeoutSec.max}
      bind:value={settings.openTimeoutSec}
    />
    <NumberField
      label="Bid countdown"
      unit="sec"
      min={bidTimeoutSec.min}
      max={bidTimeoutSec.max}
      bind:value={settings.bidTimeoutSec}
    />
  </div>

  <div class="grid grid-cols-2 gap-3">
    <div class="flex min-w-0 flex-col gap-1.5">
      <Label for="{uid}-audience" class="block truncate leading-normal">Who can vote</Label>
      <Select.Root
        type="single"
        {disabled}
        bind:value={() => settings.votingAudience, (v) => (settings.votingAudience = v as Audience)}
      >
        <Select.Trigger id="{uid}-audience" class="w-full data-[size=default]:h-10">
          {AUDIENCE_OPTIONS[settings.votingAudience]}
        </Select.Trigger>
        <Select.Content>
          {#each Object.entries(AUDIENCE_OPTIONS) as [value, label] (value)}
            <Select.Item {value} {label} />
          {/each}
        </Select.Content>
      </Select.Root>
    </div>
    <NumberField
      label="Voting window"
      unit="hours"
      min={1}
      max={168}
      bind:value={settings.votingWindowHours}
    />
  </div>
</fieldset>
