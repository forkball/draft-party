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
  import { Label } from "../ui/label/index.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";

  let {
    create,
    oncreated,
  }: {
    create: (body: CreateRoomRequest) => Promise<RoomView>;
    oncreated: (room: RoomView) => void;
  } = $props();

  const uid = $props.id();

  /**
   * Where the group follows the draft. "here": this device is the shared screen, and hosts the
   * room without a seat. "screen": the owner plays, and another device is the shared screen.
   */
  type Watch = "phones" | "here" | "screen";
  const WATCH_CHOICES: readonly { value: Watch; label: string; hint: string }[] = [
    { value: "phones", label: "On their phones", hint: "Each phone shows the draft." },
    {
      value: "here",
      label: "On this screen",
      hint: "This TV or laptop hosts the room and shows the draft, but doesn't play. Everyone joins on their phones.",
    },
    {
      value: "screen",
      label: "On another screen",
      hint: "You play from this device, and a TV or laptop shows the draft and plays the music.",
    },
  ];

  let displayName = $state(loadDisplayName());
  let watch = $state<Watch>("phones");
  const host = $derived(watch === "here");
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
  <fieldset class="min-w-0">
    <legend id="{uid}-watch" class="mb-1.5 text-sm font-medium">Where does everyone watch?</legend>
    <!-- The server keeps a hosted room's display on, so "here" needs no setting. -->
    <RadioGroup.Root
      disabled={busy}
      class="gap-2"
      aria-labelledby="{uid}-watch"
      bind:value={
        () => watch,
        (value) => {
          watch = value as Watch;
          settings.display = watch === "screen";
        }
      }
    >
      {#each WATCH_CHOICES as { value, label, hint } (value)}
        <div class="flex items-start gap-2">
          <RadioGroup.Item
            {value}
            id="{uid}-watch-{value}"
            class="mt-0.5"
            aria-describedby="{uid}-watch-{value}-hint"
          />
          <div>
            <Label for="{uid}-watch-{value}">{label}</Label>
            <p id="{uid}-watch-{value}-hint" class="text-sm text-muted-foreground">{hint}</p>
          </div>
        </div>
      {/each}
    </RadioGroup.Root>
  </fieldset>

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

  <SettingsFields part="upFront" bind:settings disabled={busy} withoutDisplay />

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
        <SettingsFields part="rest" bind:settings disabled={busy} withoutDisplay />
      </div>
    {/if}
  </div>

  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : "Create room"}</Button>
</form>
