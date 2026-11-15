<script lang="ts">
  import { onMount } from "svelte";
  import { DEFAULT_ROOM_SETTINGS, type CreateRoomRequest, type RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/display-name.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/settings.ts";
  import SettingsFields from "./SettingsFields.svelte";

  let {
    create,
    oncreated,
  }: {
    create: (body: CreateRoomRequest) => Promise<RoomView>;
    oncreated: (room: RoomView) => void;
  } = $props();

  let displayName = $state(loadDisplayName());
  let settings = $state({ ...DEFAULT_ROOM_SETTINGS });
  let busy = $state(false);
  let error = $state("");
  // The home page is prerendered. Until it hydrates, typing would be wiped and
  // a submit would be the browser's own, reloading the page.
  let ready = $state(false);
  onMount(() => (ready = true));

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      saveDisplayName(displayName);
      const patch = changedSettings(DEFAULT_ROOM_SETTINGS, settings);
      const room = await create({
        displayName,
        ...(Object.keys(patch).length > 0 && { settings: patch }),
      });
      oncreated(room);
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
  }
</script>

<form class="card" onsubmit={submit} aria-labelledby="create-heading">
  <h2 id="create-heading">Create a room</h2>
  <fieldset disabled={!ready}>
    <label>
      Your name
      <input bind:value={displayName} required maxlength="24" autocomplete="nickname" />
    </label>
    <details>
      <summary>Settings</summary>
      <SettingsFields bind:settings disabled={busy} />
    </details>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit" disabled={busy}>{busy ? "Creating…" : "Create room"}</button>
  </fieldset>
</form>
