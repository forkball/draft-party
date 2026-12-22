<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { rooms } from "#lib/api/endpoints.ts";
  import DraftScreen from "#lib/components/draft/DraftScreen.svelte";
  import DeleteRoomButton from "#lib/components/rooms/DeleteRoomButton.svelte";
  import DraftRundown from "#lib/components/rooms/DraftRundown.svelte";
  import ErrorAlert from "#lib/components/ui/ErrorAlert.svelte";
  import JoinRoomForm from "#lib/components/rooms/JoinRoomForm.svelte";
  import Lobby from "#lib/components/rooms/Lobby.svelte";
  import { openLiveRoom } from "#lib/live/connect.ts";
  import { codeMessage, errorMessage } from "#lib/errors.ts";
  import { colorsById } from "#lib/players/colors.ts";
  import { RoomPage } from "#lib/rooms/room.svelte.ts";
  import PageMeta from "#lib/components/site/PageMeta.svelte";
  import { loadPlayerColor } from "#lib/session/player-color.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  // The server renders the head, so an invite link gets a preview, and "Loading room…":
  // the room is driven by a socket, so it loads in the browser, once `start()` runs.
  const code = $derived(page.params.code!.toUpperCase());
  const api = rooms();

  // A fresh state for each room, so nothing carries over when the code changes.
  const roomPage = $derived(
    new RoomPage(code, {
      getRoom: (code) => api.get(code),
      openLive: openLiveRoom,
      toVoting: () => void goto(resolve("/vote/[code]", { code })),
    }),
  );
  $effect(() => roomPage.start());

  const room = $derived(roomPage.room);
  const live = $derived(roomPage.live);
  const draft = $derived(roomPage.draft);
  const error = $derived(roomPage.error);
  const joined = $derived(roomPage.joined);
  const isOwner = $derived(roomPage.isOwner);

  const deleteRoom = () => api.delete(code);
  const leaveDeleted = () => goto(resolve("/"));
</script>

<PageMeta title="Room {code} · Draft Party" cardTitle="You're invited to a Draft Party" noindex />

{#if live?.status === "reconnecting"}
  <p role="status" class="rounded-lg bg-muted px-3 py-2 text-center text-sm">Reconnecting…</p>
{/if}

{#if live?.deleted}
  <PageHeading>Room {code}</PageHeading>
  {#if live.room?.status === "drafting"}
    <p>The owner cancelled the draft, and the room has been deleted.</p>
  {:else}
    <p>This room has been deleted.</p>
  {/if}
  <p><a href={resolve("/")}>Back to the start</a></p>
{:else if error}
  <PageHeading>Room {code}</PageHeading>
  <ErrorAlert message={errorMessage(error)} />
  <p><a href={resolve("/")}>Back to the start</a></p>
{:else if !room}
  <p class="text-muted-foreground">Loading room…</p>
{:else if live && draft}
  <h1 class="sr-only">Draft in room {room.code}</h1>
  <DraftScreen
    view={draft.view}
    artists={draft.artists}
    you={live.you}
    serverOffset={live.serverOffset}
    online={live.online}
    actions={live.actions}
    feedback={live.feedback}
    votingHref={resolve("/vote/[code]", { code: room.code })}
    colors={colorsById(room.players)}
    genres={room.settings.genres}
    decades={room.settings.decades}
    sound={!room.settings.display}
  />
  {#if isOwner && draft.view.phase !== "complete"}
    <DeleteRoomButton code={room.code} drafting {deleteRoom} ondeleted={leaveDeleted} />
  {/if}
{:else if isOwner && !joined}
  <PageHeading>Room {room.code}</PageHeading>
  <p>You host this room from its shared display, without playing.</p>
  <p><a href={resolve("/r/[code]/display", { code: room.code })}>Open the display</a></p>
{:else if joined && room.status === "lobby"}
  <h1 class="sr-only">Room {room.code}</h1>
  <Lobby
    {room}
    shareUrl={page.url.href}
    displayUrl={new URL(resolve("/r/[code]/display", { code: room.code }), page.url.origin).href}
    online={live?.online}
    updateSettings={(patch) => api.updateSettings(code, patch)}
    leave={() => api.leave(code)}
    setReady={(ready) => api.updatePlayer(code, { ready })}
    setColor={(color) => api.updatePlayer(code, { color })}
    {deleteRoom}
    start={live?.status === "live" ? () => live.start() : undefined}
    onchange={(updated) => roomPage.received(updated)}
    onleft={() => goto(resolve("/"))}
    ondeleted={leaveDeleted}
  />
{:else if joined && room.status === "drafting"}
  <PageHeading>Room {room.code}</PageHeading>
  {#if live?.status === "failed" && live.failure}
    <ErrorAlert message={codeMessage(live.failure)} />
  {:else if live?.status === "live"}
    <p>The server couldn't pick this draft back up after it restarted, so it can't carry on.</p>
    {#if isOwner}
      <DeleteRoomButton code={room.code} drafting {deleteRoom} ondeleted={leaveDeleted} />
    {/if}
  {:else}
    <p class="text-muted-foreground">Connecting to the draft…</p>
  {/if}
{:else if joined}
  <PageHeading>Room {room.code}</PageHeading>
  <p>The draft is over.</p>
  <!-- The room doesn't say whether naming, voting or the results are up, so the link doesn't either. -->
  <p><a href={resolve("/vote/[code]", { code: room.code })}>Continue</a></p>
{:else if room.status === "lobby"}
  <PageHeading>Room {room.code}</PageHeading>
  <!-- The rules first, so someone opening a link knows what they're joining before they pick a name. -->
  <DraftRundown settings={room.settings} />
  <JoinRoomForm
    {room}
    join={(displayName) => api.join(code, { displayName, color: loadPlayerColor() })}
    onjoined={(updated) => roomPage.received(updated)}
  />
{:else}
  <PageHeading>Room {room.code}</PageHeading>
  <p>This draft is already in progress, so nobody new can join.</p>
  <p><a href={resolve("/")}>Back to the start</a></p>
{/if}
