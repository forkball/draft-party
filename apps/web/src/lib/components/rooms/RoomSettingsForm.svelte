<script lang="ts">
  import type { RoomSettingsPatch, RoomView } from "@draft/api";
  import { untrack } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/rooms/settings.ts";
  import SettingsFields from "./SettingsFields.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";

  /** The owner's form for a room's settings, in the lobby. */
  let {
    room,
    updateSettings,
    onchange,
    disabled = false,
    hosted = false,
    wide = false,
  }: {
    room: RoomView;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
    onchange?: (room: RoomView) => void;
    disabled?: boolean;
    /** The owner hosts from the shared display, so it stays on, and the genres and decades come first. */
    hosted?: boolean;
    /** Two columns where there's room. */
    wide?: boolean;
  } = $props();

  // The owner edits a copy. A refresh replaces it only while it has no unsaved changes.
  let saved = $state.raw(untrack(() => room.settings));
  let draft = $state(untrack(() => ({ ...room.settings })));
  const patch = $derived(changedSettings(saved, draft));
  const dirty = $derived(Object.keys(patch).length > 0);
  $effect(() => {
    const next = room.settings;
    untrack(() => {
      if (!dirty) draft = { ...next };
      saved = next;
    });
  });

  let busy = $state(false);
  let error = $state("");

  async function save(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      const updated = await updateSettings(patch);
      saved = updated.settings;
      draft = { ...updated.settings };
      onchange?.(updated);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-4" onsubmit={save}>
  <SettingsFields
    bind:settings={draft}
    disabled={disabled || busy}
    joined={room.players.length}
    withoutDisplay={hosted}
    {wide}
    filtersFirst={hosted}
  />
  <Button type="submit" variant="outline" disabled={disabled || busy || !dirty}>
    Save settings
  </Button>
  {#if error}<ErrorAlert message={error} />{/if}
</form>
