<script lang="ts">
  import { onMount } from "svelte";
  import { DEFAULT_ROOM_SETTINGS, type CreateRoomRequest, type RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/display-name.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/settings.ts";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import SettingsFields from "./SettingsFields.svelte";
  import ErrorAlert from "./ErrorAlert.svelte";
  import { Button } from "./ui/button/index.ts";
  import * as Card from "./ui/card/index.ts";
  import * as Collapsible from "./ui/collapsible/index.ts";
  import { Input } from "./ui/input/index.ts";
  import { Label } from "./ui/label/index.ts";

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

<Card.Root>
  <form class="contents" onsubmit={submit} aria-labelledby="create-heading">
    <Card.Header>
      <Card.Title><h2 id="create-heading">Create a room</h2></Card.Title>
    </Card.Header>
    <Card.Content>
      <fieldset class="flex min-w-0 flex-col gap-4" disabled={!ready}>
        <div class="flex flex-col gap-1.5">
          <Label for="create-name">Your name</Label>
          <Input
            id="create-name"
            class="h-10"
            bind:value={displayName}
            required
            maxlength={24}
            autocomplete="nickname"
          />
        </div>
        <Collapsible.Root>
          <Collapsible.Trigger
            class="group flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            Settings
            <ChevronDownIcon
              class="size-4 transition-transform group-data-[state=open]:rotate-180"
              aria-hidden="true"
            />
          </Collapsible.Trigger>
          <Collapsible.Content class="pt-3">
            <SettingsFields bind:settings disabled={busy} />
          </Collapsible.Content>
        </Collapsible.Root>
        {#if error}<ErrorAlert message={error} />{/if}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating…" : "Create room"}</Button
        >
      </fieldset>
    </Card.Content>
  </form>
</Card.Root>
