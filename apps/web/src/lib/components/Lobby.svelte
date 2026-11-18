<script lang="ts">
  import { MIN_PLAYERS, type RoomSettingsPatch, type RoomView } from "@draft/api";
  import { untrack } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/settings.ts";
  import ErrorAlert from "./ErrorAlert.svelte";
  import PlayerList from "./PlayerList.svelte";
  import SettingsFields from "./SettingsFields.svelte";
  import SettingsSummary from "./SettingsSummary.svelte";
  import ShareButton from "./ShareButton.svelte";
  import { Button, buttonVariants } from "./ui/button/index.ts";
  import * as Card from "./ui/card/index.ts";
  import * as Dialog from "./ui/dialog/index.ts";

  let {
    room,
    shareUrl,
    updateSettings,
    online,
    leave,
    deleteRoom,
    start,
    onchange,
    onleft,
    ondeleted,
  }: {
    room: RoomView;
    shareUrl: string;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
    /** Who's connected, once the live connection knows. */
    online?: ReadonlySet<string>;
    leave: () => Promise<void>;
    /** Deletes the room. Owner only. */
    deleteRoom: () => Promise<void>;
    /** Starts the draft. Missing until the live connection is up, so the button stays off. */
    start?: () => Promise<void>;
    onchange: (room: RoomView) => void;
    onleft: () => void;
    ondeleted: () => void;
  } = $props();

  let confirmingDelete = $state(false);

  const isOwner = $derived(room.you?.isOwner ?? false);
  const enoughPlayers = $derived(room.players.length >= MIN_PLAYERS);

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

  async function run(action: () => Promise<void>) {
    busy = true;
    error = "";
    try {
      await action();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    return run(async () => {
      const updated = await updateSettings(patch);
      saved = updated.settings;
      draft = { ...updated.settings };
      onchange(updated);
    });
  }
</script>

<section aria-label="Room code">
  <Card.Root>
    <Card.Content class="items-center gap-1 text-center">
      <p class="text-sm text-muted-foreground">Room code</p>
      <p class="font-mono text-4xl leading-none font-bold tracking-[0.15em]">{room.code}</p>
      <div class="mt-2 flex flex-col items-center gap-1">
        <ShareButton code={room.code} url={shareUrl} />
      </div>
    </Card.Content>
  </Card.Root>
</section>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Players ({room.players.length}/{room.maxPlayers})</h2></Card.Title>
  </Card.Header>
  <Card.Content>
    <PlayerList players={room.players} maxPlayers={room.maxPlayers} {online} />
  </Card.Content>
</Card.Root>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Settings</h2></Card.Title>
    {#if !isOwner}
      <Card.Description>Only the room owner can change these.</Card.Description>
    {/if}
  </Card.Header>
  <Card.Content>
    {#if isOwner}
      <form class="flex flex-col gap-4" onsubmit={save}>
        <SettingsFields bind:settings={draft} disabled={busy} joined={room.players.length} />
        <Button type="submit" variant="outline" disabled={busy || !dirty}>Save settings</Button>
      </form>
    {:else}
      <SettingsSummary settings={room.settings} />
    {/if}
  </Card.Content>
</Card.Root>

{#if error}<ErrorAlert message={error} />{/if}

{#if isOwner}
  <Button
    size="lg"
    class="h-12 text-base"
    disabled={busy || !enoughPlayers || !start}
    onclick={() => start && run(start)}
  >
    Start the draft
  </Button>
  <p class="text-center text-sm text-muted-foreground">
    {#if !enoughPlayers}
      You need at least {MIN_PLAYERS} players to start.
    {:else if !start}
      Connecting to the room…
    {/if}
  </p>
  <Dialog.Root bind:open={confirmingDelete}>
    <Dialog.Trigger
      class={buttonVariants({
        variant: "link",
        class: "self-center text-muted-foreground hover:text-destructive",
      })}
      disabled={busy}
    >
      Delete room
    </Dialog.Trigger>
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>Delete room {room.code}?</Dialog.Title>
        <Dialog.Description>
          Everyone in the lobby is sent out, and the code stops working. This can't be undone.
        </Dialog.Description>
      </Dialog.Header>
      <Dialog.Footer>
        <Dialog.Close class={buttonVariants({ variant: "outline" })} disabled={busy}>
          Keep room
        </Dialog.Close>
        <Button
          variant="destructive"
          disabled={busy}
          onclick={() =>
            run(async () => {
              try {
                await deleteRoom();
              } finally {
                confirmingDelete = false;
              }
              ondeleted();
            })}
        >
          Delete room
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
{:else}
  <p class="text-center text-sm text-muted-foreground">Waiting for the owner to start the draft.</p>
  <Button
    variant="link"
    class="self-center text-muted-foreground"
    disabled={busy}
    onclick={() =>
      run(async () => {
        await leave();
        onleft();
      })}
  >
    Leave room
  </Button>
{/if}
