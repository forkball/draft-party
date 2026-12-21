<script lang="ts">
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import { DEFAULT_ROOM_SETTINGS, type CreateRoomRequest, type RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/session/display-name.ts";
  import { loadPlayerColor } from "#lib/session/player-color.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { plural } from "#lib/format.ts";
  import { changedSettings, inPart } from "#lib/rooms/settings.ts";
  import SettingsFields from "./SettingsFields.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { cn } from "../ui/shadcn.ts";
  import Field from "../ui/Field.svelte";
  import Checkbox from "../ui/Checkbox.svelte";

  let {
    create,
    oncreated,
  }: {
    create: (body: CreateRoomRequest) => Promise<RoomView>;
    oncreated: (room: RoomView) => void;
  } = $props();

  const uid = $props.id();

  let displayName = $state(loadDisplayName());
  // Created on the shared screen itself: the owner hosts from it, and takes no seat.
  let host = $state(false);
  let settings = $state({ ...DEFAULT_ROOM_SETTINGS });
  // The less used settings are folded away: the owner can change them in the lobby until the
  // draft starts.
  let showSettings = $state(false);
  let busy = $state(false);
  let error = $state("");

  const patch = $derived(changedSettings(DEFAULT_ROOM_SETTINGS, settings));
  const foldedChanges = $derived(
    Object.keys(patch).filter((key) => inPart("rest", key as keyof typeof patch)).length,
  );

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      const changed = Object.keys(patch).length > 0 && { settings: patch };
      if (!host) saveDisplayName(displayName);
      const room = await create(
        host ? { ...changed } : { displayName, color: loadPlayerColor(), ...changed },
      );
      oncreated(room);
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-4" onsubmit={submit}>
  <div>
    <Checkbox bind:checked={host} disabled={busy} aria-describedby="{uid}-host-hint">
      This is the TV or laptop everyone watches
    </Checkbox>
    <p id="{uid}-host-hint" class="mt-1 pl-6 text-sm text-muted-foreground">
      It hosts the room and shows the draft, but doesn't play. Everyone joins on their phones.
    </p>
  </div>

  {#if !host}
    <Field id="create-name" label="Your name">
      <Input
        id="create-name"
        class="h-10"
        bind:value={displayName}
        required
        maxlength={DISPLAY_NAME_MAX}
        autocomplete="nickname"
      />
    </Field>
  {/if}

  <SettingsFields part="upFront" bind:settings disabled={busy} hosted={host} />

  <div>
    <Button
      variant="link"
      class="h-auto gap-1 px-0 text-muted-foreground"
      aria-expanded={showSettings}
      aria-controls="{uid}-settings"
      onclick={() => (showSettings = !showSettings)}
    >
      More settings{foldedChanges > 0 ? ` · ${plural(foldedChanges, "change")}` : ""}
      <ChevronDownIcon class={cn("transition-transform", showSettings && "rotate-180")} />
    </Button>
    {#if showSettings}
      <div id="{uid}-settings" class="mt-3 border-t pt-4">
        <SettingsFields part="rest" bind:settings disabled={busy} hosted={host} />
      </div>
    {/if}
  </div>

  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : "Create room"}</Button>
</form>
