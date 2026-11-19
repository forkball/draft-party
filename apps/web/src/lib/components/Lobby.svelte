<script lang="ts">
  import { MIN_PLAYERS, type RoomSettingsPatch, type RoomView } from "@draft/api";
  import { untrack } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/settings.ts";
  import DraftRundown from "./DraftRundown.svelte";
  import DeleteRoomButton from "./DeleteRoomButton.svelte";
  import ErrorAlert from "./ErrorAlert.svelte";
  import PlayerList from "./PlayerList.svelte";
  import SettingsFields from "./SettingsFields.svelte";
  import SettingsSummary from "./SettingsSummary.svelte";
  import ShareButton from "./ShareButton.svelte";
  import { Button } from "./ui/button/index.ts";
  import * as Card from "./ui/card/index.ts";

  let {
    room,
    shareUrl,
    updateSettings,
    online,
    leave,
    setReady,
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
    /** Says this player is ready for the draft to start, or takes it back. */
    setReady: (ready: boolean) => Promise<RoomView>;
    /** Deletes the room. Owner only. */
    deleteRoom: () => Promise<void>;
    /** Starts the draft. Missing until the live connection is up, so the button stays off. */
    start?: () => Promise<void>;
    onchange: (room: RoomView) => void;
    onleft: () => void;
    ondeleted: () => void;
  } = $props();

  const isOwner = $derived(room.you?.isOwner ?? false);
  const enoughPlayers = $derived(room.players.length >= MIN_PLAYERS);
  const ready = $derived(room.players.find((p) => p.playerId === room.you?.playerId)?.ready);
  const notReady = $derived(room.players.filter((p) => !p.ready).map((p) => p.displayName));
  const names = new Intl.ListFormat("en", { type: "conjunction" });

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
  // Shown next to the control that failed, since they're spread down the page.
  let errorAt = $state<"players" | "settings" | "end">("players");

  async function run(action: () => Promise<void>, at: typeof errorAt = "players") {
    busy = true;
    error = "";
    errorAt = at;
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
    }, "settings");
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
    <PlayerList players={room.players} maxPlayers={room.maxPlayers} {online} showReady />
  </Card.Content>
  <Card.Footer class="flex flex-col items-stretch gap-2">
    {#if isOwner}
      <Button
        size="lg"
        class="h-12 text-base"
        disabled={busy || !enoughPlayers || notReady.length > 0 || !start}
        onclick={() => start && run(start)}
      >
        Start the draft
      </Button>
      <p class="text-center text-sm text-muted-foreground">
        {#if !enoughPlayers}
          You need at least {MIN_PLAYERS} players to start.
        {:else if notReady.length > 0}
          Waiting for {names.format(notReady)} to be ready.
        {:else if !start}
          Connecting to the room…
        {/if}
      </p>
    {:else}
      <Button
        size="lg"
        class="h-12 text-base"
        variant={ready ? "outline" : "default"}
        aria-pressed={ready}
        disabled={busy}
        onclick={() => run(async () => onchange(await setReady(!ready)))}
      >
        {ready ? "Not ready" : "I'm ready"}
      </Button>
      <p class="text-center text-sm text-muted-foreground">
        {ready
          ? "Waiting for the owner to start the draft."
          : "The owner can start once everyone is ready."}
      </p>
    {/if}
    {#if error && errorAt === "players"}<ErrorAlert message={error} />{/if}
  </Card.Footer>
</Card.Root>

<!-- The saved settings, not the owner's unsaved edits: that's the draft everyone else will play. -->
<DraftRundown settings={room.settings} />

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
        {#if error && errorAt === "settings"}<ErrorAlert message={error} />{/if}
      </form>
    {:else}
      <SettingsSummary settings={room.settings} />
    {/if}
  </Card.Content>
</Card.Root>

{#if error && errorAt === "end"}<ErrorAlert message={error} />{/if}
{#if isOwner}
  <DeleteRoomButton code={room.code} disabled={busy} {deleteRoom} {ondeleted} />
{:else}
  <Button
    variant="link"
    class="self-center text-muted-foreground"
    disabled={busy}
    onclick={() =>
      run(async () => {
        await leave();
        onleft();
      }, "end")}
  >
    Leave room
  </Button>
{/if}
