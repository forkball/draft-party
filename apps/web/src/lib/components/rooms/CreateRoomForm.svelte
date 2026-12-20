<script lang="ts">
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import { DEFAULT_ROOM_SETTINGS, type CreateRoomRequest, type RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/session/display-name.ts";
  import { loadPlayerColor } from "#lib/session/player-color.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { plural } from "#lib/format.ts";
  import { changedSettings } from "#lib/rooms/settings.ts";
  import SettingsFields from "./SettingsFields.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { cn } from "../ui/shadcn.ts";
  import Field from "../ui/Field.svelte";

  let {
    create,
    oncreated,
  }: {
    create: (body: CreateRoomRequest) => Promise<RoomView>;
    oncreated: (room: RoomView) => void;
  } = $props();

  const uid = $props.id();

  let displayName = $state(loadDisplayName());
  let settings = $state({ ...DEFAULT_ROOM_SETTINGS });
  // Folded away, since the owner can change every setting in the lobby until the draft starts.
  let showSettings = $state(false);
  let busy = $state(false);
  let error = $state("");

  const patch = $derived(changedSettings(DEFAULT_ROOM_SETTINGS, settings));
  const changed = $derived(Object.keys(patch).length);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      saveDisplayName(displayName);
      const room = await create({
        displayName,
        color: loadPlayerColor(),
        ...(changed > 0 && { settings: patch }),
      });
      oncreated(room);
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-4" onsubmit={submit}>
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

  <div class="rounded-lg border">
    <Button
      variant="ghost"
      class="h-auto w-full justify-between px-3 py-2.5 font-normal"
      aria-expanded={showSettings}
      aria-controls="{uid}-settings"
      onclick={() => (showSettings = !showSettings)}
    >
      <span class="flex flex-col items-start text-left">
        <span class="font-medium">Room settings</span>
        <span class="text-xs text-muted-foreground">
          {changed > 0 ? `${plural(changed, "change")} from the defaults` : "Using the defaults"}
        </span>
      </span>
      <ChevronDownIcon
        class={cn("text-muted-foreground transition-transform", showSettings && "rotate-180")}
      />
    </Button>
    {#if showSettings}
      <div id="{uid}-settings" class="border-t p-3">
        <SettingsFields bind:settings disabled={busy} />
      </div>
    {/if}
  </div>

  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : "Create room"}</Button>
</form>
