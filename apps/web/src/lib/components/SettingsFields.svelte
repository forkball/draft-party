<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import { AUDIENCE_LABELS, VISIBILITY_LABELS } from "#lib/settings.ts";

  let { settings = $bindable(), disabled = false }: { settings: RoomSettings; disabled?: boolean } =
    $props();

  const { budget, openTimeoutSec, bidTimeoutSec } = AUCTION_SETTINGS;
  const uid = $props.id();
</script>

<fieldset class="settings" {disabled}>
  <legend class="visually-hidden">Room settings</legend>

  <fieldset>
    <legend>Visibility</legend>
    {#each Object.entries(VISIBILITY_LABELS) as [value, label] (value)}
      <label class="choice">
        <input type="radio" name="{uid}-visibility" {value} bind:group={settings.visibility} />
        {label}
      </label>
    {/each}
  </fieldset>

  <label>
    Budget per player ($)
    <input
      type="number"
      inputmode="numeric"
      required
      min={budget.min}
      max={budget.max}
      bind:value={settings.budget}
    />
  </label>

  <div class="row">
    <label>
      Opening offer time (s)
      <input
        type="number"
        inputmode="numeric"
        required
        min={openTimeoutSec.min}
        max={openTimeoutSec.max}
        bind:value={settings.openTimeoutSec}
      />
    </label>
    <label>
      Bidding countdown (s)
      <input
        type="number"
        inputmode="numeric"
        required
        min={bidTimeoutSec.min}
        max={bidTimeoutSec.max}
        bind:value={settings.bidTimeoutSec}
      />
    </label>
  </div>

  <div class="row">
    <label>
      Who can vote
      <select bind:value={settings.votingAudience}>
        {#each Object.entries(AUDIENCE_LABELS) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
    <label>
      Voting window (hours)
      <input
        type="number"
        inputmode="numeric"
        required
        min="1"
        max="168"
        bind:value={settings.votingWindowHours}
      />
    </label>
  </div>
</fieldset>
