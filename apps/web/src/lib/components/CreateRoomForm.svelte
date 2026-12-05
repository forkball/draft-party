<script lang="ts">
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import {
    DEFAULT_ROOM_SETTINGS,
    type CreateRoomRequest,
    type FilterArtist,
    type RoomView,
  } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/session/display-name.ts";
  import { loadPlayerColor } from "#lib/session/player-color.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/rooms/settings.ts";
  import SettingsFields from "./SettingsFields.svelte";
  import ErrorAlert from "./ErrorAlert.svelte";
  import { Button } from "./ui/button/index.ts";
  import { Input } from "./ui/input/index.ts";
  import { Label } from "./ui/label/index.ts";
  import { Separator } from "./ui/separator/index.ts";

  let {
    create,
    oncreated,
    artists,
  }: {
    create: (body: CreateRoomRequest) => Promise<RoomView>;
    oncreated: (room: RoomView) => void;
    /** Every artist's genres and decades, for the settings to count with. Null while they load. */
    artists?: readonly FilterArtist[] | null;
  } = $props();

  let displayName = $state(loadDisplayName());
  let settings = $state({ ...DEFAULT_ROOM_SETTINGS });
  let busy = $state(false);
  let error = $state("");

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      saveDisplayName(displayName);
      const patch = changedSettings(DEFAULT_ROOM_SETTINGS, settings);
      const color = loadPlayerColor();
      const room = await create({
        displayName,
        ...(color && { color }),
        ...(Object.keys(patch).length > 0 && { settings: patch }),
      });
      oncreated(room);
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-4" onsubmit={submit}>
  <div class="flex flex-col gap-1.5">
    <Label for="create-name">Your name</Label>
    <Input
      id="create-name"
      class="h-10"
      bind:value={displayName}
      required
      maxlength={DISPLAY_NAME_MAX}
      autocomplete="nickname"
    />
  </div>
  <Separator />
  <SettingsFields bind:settings disabled={busy} {artists} />
  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : "Create room"}</Button>
</form>
