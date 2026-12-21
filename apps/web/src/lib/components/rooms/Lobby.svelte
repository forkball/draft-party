<script lang="ts">
  import type { PlayerColor, RoomSettingsPatch, RoomView } from "@draft/api";
  import { resolve } from "$app/paths";
  import { errorMessage } from "#lib/errors.ts";
  import { savePlayerColor } from "#lib/session/player-color.ts";
  import ColorPicker from "../players/ColorPicker.svelte";
  import DraftRundown from "./DraftRundown.svelte";
  import DeleteRoomButton from "./DeleteRoomButton.svelte";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import PlayerList from "./PlayerList.svelte";
  import RoomSettingsForm from "./RoomSettingsForm.svelte";
  import SettingsSummary from "./SettingsSummary.svelte";
  import StartDraftButton from "./StartDraftButton.svelte";
  import ShareButton from "../ui/ShareButton.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";

  let {
    room,
    shareUrl,
    displayUrl,
    updateSettings,
    online,
    leave,
    setReady,
    setColor,
    deleteRoom,
    start,
    onchange,
    onleft,
    ondeleted,
  }: {
    room: RoomView;
    shareUrl: string;
    /** Where a shared screen opens the room, in full, to read out. */
    displayUrl: string;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
    /** Who's connected, once the live connection knows. */
    online?: ReadonlySet<string>;
    leave: () => Promise<void>;
    /** Says this player is ready for the draft to start, or takes it back. */
    setReady: (ready: boolean) => Promise<RoomView>;
    /** Changes this player's color. */
    setColor: (color: PlayerColor) => Promise<RoomView>;
    /** Deletes the room. Owner only. */
    deleteRoom: () => Promise<void>;
    /** Starts the draft. Missing until the live connection is up, so the button stays off. */
    start?: () => Promise<void>;
    onchange: (room: RoomView) => void;
    onleft: () => void;
    ondeleted: () => void;
  } = $props();

  const isOwner = $derived(room.you?.isOwner ?? false);
  const me = $derived(room.players.find((p) => p.playerId === room.you?.playerId));
  const ready = $derived(me?.ready);
  const takenBy = $derived(
    Object.fromEntries(
      room.players.filter((p) => p !== me && p.color).map((p) => [p.color, p.displayName] as const),
    ),
  );

  let busy = $state(false);
  // Shown next to the controls that failed, as they're far apart on a phone.
  let error = $state<{ at: Action; message: string }>();
  type Action = "start" | "leave" | "color";

  async function run(at: Action, action: () => Promise<void>) {
    busy = true;
    error = undefined;
    try {
      await action();
    } catch (e) {
      error = { at, message: errorMessage(e) };
    } finally {
      busy = false;
    }
  }
</script>

<section aria-label="Room code">
  <Card.Root>
    <Card.Content class="items-center gap-1 text-center">
      <p class="text-sm text-muted-foreground">Room code</p>
      <p class="font-mono text-4xl leading-none font-bold tracking-[0.15em]">{room.code}</p>
      <div class="mt-2 flex flex-col items-center gap-1">
        <ShareButton url={shareUrl} />
      </div>
      {#if room.settings.display}
        <p class="mt-3 text-sm text-muted-foreground">
          On the shared screen, open
          <a
            href={resolve("/r/[code]/display", { code: room.code })}
            target="_blank"
            class="font-medium break-all">{displayUrl}</a
          >
        </p>
      {/if}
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
  {#if me}
    <Card.Footer class="flex-col items-start gap-2 border-t">
      <ColorPicker
        label="Your color"
        value={me.color}
        {takenBy}
        disabled={busy}
        onpick={(color) =>
          run("color", async () => {
            onchange(await setColor(color));
            // The next room asks for it too.
            savePlayerColor(color);
          })}
      />
      {#if error?.at === "color"}<ErrorAlert message={error.message} />{/if}
    </Card.Footer>
  {/if}
</Card.Root>

<div class="flex flex-col gap-2">
  {#if isOwner}
    <StartDraftButton {room} {start} disabled={busy} />
  {:else}
    <Button
      size="lg"
      class="h-12 text-base"
      variant={ready ? "outline" : "default"}
      aria-pressed={ready}
      disabled={busy}
      onclick={() => run("start", async () => onchange(await setReady(!ready)))}
    >
      {ready ? "Not ready" : "I'm ready"}
    </Button>
    <p class="text-center text-sm text-muted-foreground">
      {ready
        ? "Waiting for the owner to start the draft."
        : "The owner can start once everyone is ready."}
    </p>
  {/if}
  {#if error?.at === "start"}<ErrorAlert message={error.message} />{/if}
</div>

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
      <RoomSettingsForm {room} {updateSettings} {onchange} disabled={busy} />
    {:else}
      <SettingsSummary settings={room.settings} />
    {/if}
  </Card.Content>
</Card.Root>

{#if isOwner}
  <DeleteRoomButton code={room.code} disabled={busy} {deleteRoom} {ondeleted} />
{:else}
  <Button
    variant="link"
    class="self-center text-muted-foreground"
    disabled={busy}
    onclick={() =>
      run("leave", async () => {
        await leave();
        onleft();
      })}
  >
    Leave room
  </Button>
  {#if error?.at === "leave"}<ErrorAlert message={error.message} />{/if}
{/if}
