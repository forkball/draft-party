<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import { AUDIENCE_OPTIONS, VISIBILITY_LABELS } from "#lib/settings.ts";

  let { settings = $bindable(), disabled = false }: { settings: RoomSettings; disabled?: boolean } =
    $props();

  const { budget, openTimeoutSec, bidTimeoutSec } = AUCTION_SETTINGS;
  const uid = $props.id();
</script>

<!-- Units sit inside the inputs, so labels stay short enough for one line at 360px. -->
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

  <div class="row">
    <label>
      <span class="label-text">Budget per player</span>
      <span class="with-unit prefix">
        <span class="unit">$</span>
        <input
          type="number"
          inputmode="numeric"
          required
          min={budget.min}
          max={budget.max}
          bind:value={settings.budget}
        />
      </span>
    </label>
  </div>

  <div class="row">
    <label>
      <span class="label-text">Opening offer</span>
      <span class="with-unit">
        <input
          type="number"
          inputmode="numeric"
          required
          min={openTimeoutSec.min}
          max={openTimeoutSec.max}
          bind:value={settings.openTimeoutSec}
        />
        <span class="unit">sec</span>
      </span>
    </label>
    <label>
      <span class="label-text">Bid countdown</span>
      <span class="with-unit">
        <input
          type="number"
          inputmode="numeric"
          required
          min={bidTimeoutSec.min}
          max={bidTimeoutSec.max}
          bind:value={settings.bidTimeoutSec}
        />
        <span class="unit">sec</span>
      </span>
    </label>
  </div>

  <div class="row">
    <label>
      <span class="label-text">Who can vote</span>
      <select bind:value={settings.votingAudience}>
        {#each Object.entries(AUDIENCE_OPTIONS) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
    <label>
      <span class="label-text">Voting window</span>
      <span class="with-unit">
        <input
          type="number"
          inputmode="numeric"
          required
          min="1"
          max="168"
          bind:value={settings.votingWindowHours}
        />
        <span class="unit">hours</span>
      </span>
    </label>
  </div>
</fieldset>
