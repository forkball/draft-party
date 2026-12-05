<script lang="ts">
  import type { RoomView } from "@draft/api";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { ApiError, rooms } from "#lib/api/endpoints.ts";
  import DraftScreen from "#lib/components/draft/DraftScreen.svelte";
  import DeleteRoomButton from "#lib/components/DeleteRoomButton.svelte";
  import DraftRundown from "#lib/components/DraftRundown.svelte";
  import ErrorAlert from "#lib/components/ErrorAlert.svelte";
  import JoinRoomForm from "#lib/components/JoinRoomForm.svelte";
  import Lobby from "#lib/components/Lobby.svelte";
  import SettingsSummary from "#lib/components/SettingsSummary.svelte";
  import * as Card from "#lib/components/ui/card/index.ts";
  import { openLiveRoom } from "#lib/draft/connect.ts";
  import type { LiveRoom } from "#lib/draft/live-room.svelte.ts";
  import { codeMessage, errorMessage } from "#lib/errors.ts";
  import { roomFilters } from "#lib/rooms/filters.svelte.ts";

  // Until the live connection is up (or if it can't be), the page asks for the room this often.
  const REFRESH_MS = 3000;
  /** How long the "draft is over" card shows before the page moves on to voting. */
  const TO_VOTING_DELAY_MS = 3000;
  const heading = "text-2xl font-bold tracking-tight";

  const code = $derived(page.params.code!.toUpperCase());
  const api = rooms();

  let fetched = $state<RoomView>();
  let error = $state<unknown>();
  let live = $state<LiveRoom>();

  // The live connection's room is the freshest, once it has one. Its broadcasts
  // leave out `you`, so that comes from the HTTP room when they do.
  const room = $derived(
    live?.room ? { ...live.room, you: live.room.you ?? fetched?.you } : fetched,
  );
  const joined = $derived(!!room?.you?.joined);
  // Whether to connect: decided by the HTTP room, so the connection can't close itself.
  const connect = $derived(!!fetched?.you?.joined);
  const draft = $derived(live?.draft);
  const isOwner = $derived(!!room?.you?.isOwner);

  // The owner's settings offer only the genres and decades with enough artists.
  $effect(() => {
    if (isOwner && room?.status === "lobby") void roomFilters.load();
  });

  // When the draft ends in front of you, a beat to see the last result, then on to voting.
  const finished = $derived(draft?.view.phase === "complete");
  $effect(() => {
    if (!finished) return;
    const timer = setTimeout(
      () => void goto(resolve("/vote/[code]", { code })),
      TO_VOTING_DELAY_MS,
    );
    return () => clearTimeout(timer);
  });

  const deleteRoom = () => api.delete(code);
  const leaveDeleted = () => goto(resolve("/"));

  async function refresh() {
    try {
      fetched = await api.get(code);
      error = undefined;
    } catch (e) {
      // Keep showing the last room through a blip, unless the room is gone.
      if (!fetched || (e instanceof ApiError && e.code === "room_not_found")) error = e;
    }
  }

  $effect(() => {
    void code;
    fetched = undefined;
    error = undefined;
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden && live?.status !== "live") void refresh();
    }, REFRESH_MS);
    const onVisible = () => {
      if (!document.hidden && live?.status !== "live") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });

  // Players get the live connection: lobby updates, presence, the start, and the draft.
  $effect(() => {
    if (!connect) return;
    const roomCode = code;
    let close: (() => void) | undefined;
    let cancelled = false;
    openLiveRoom(roomCode)
      .then((opened) => {
        if (cancelled) return;
        live = opened;
        close = opened.connect();
      })
      // Without it, the page keeps polling, and the draft waits for a reload.
      .catch(() => {});
    return () => {
      cancelled = true;
      close?.();
      live = undefined;
    };
  });
</script>

<svelte:head>
  <title>Room {code} · Draft Party</title>
</svelte:head>

{#if live?.status === "reconnecting"}
  <p role="status" class="rounded-lg bg-muted px-3 py-2 text-center text-sm">Reconnecting…</p>
{/if}

{#if live?.deleted}
  <h1 class={heading}>Room {code}</h1>
  {#if live.room?.status === "drafting"}
    <p>The owner cancelled the draft, and the room has been deleted.</p>
  {:else}
    <p>This room has been deleted.</p>
  {/if}
  <p><a href={resolve("/")}>Back to the start</a></p>
{:else if error}
  <h1 class={heading}>Room {code}</h1>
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
    genres={room.settings.genres}
    decades={room.settings.decades}
  />
  {#if isOwner && draft.view.phase !== "complete"}
    <DeleteRoomButton code={room.code} drafting {deleteRoom} ondeleted={leaveDeleted} />
  {/if}
{:else if joined && room.status === "lobby"}
  <h1 class="sr-only">Room {room.code}</h1>
  <Lobby
    {room}
    shareUrl={page.url.href}
    online={live?.online}
    updateSettings={(patch) => api.updateSettings(code, patch)}
    leave={() => api.leave(code)}
    setReady={(ready) => api.setReady(code, { ready })}
    {deleteRoom}
    start={live?.status === "live" ? () => live!.start() : undefined}
    onchange={(updated) => (fetched = updated)}
    onleft={() => goto(resolve("/"))}
    ondeleted={leaveDeleted}
    artists={roomFilters.artists}
  />
{:else if joined && room.status === "drafting"}
  <h1 class={heading}>Room {room.code}</h1>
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
  <h1 class={heading}>Room {room.code}</h1>
  <p>The draft is over.</p>
  <p><a href={resolve("/vote/[code]", { code: room.code })}>Go to voting</a></p>
{:else if room.status === "lobby"}
  <h1 class={heading}>Room {room.code}</h1>
  <JoinRoomForm
    {room}
    join={(displayName) => api.join(code, { displayName })}
    onjoined={(updated) => (fetched = updated)}
  />
  <DraftRundown settings={room.settings} />
  <!-- Everything the owner picked, so players know what they're signing up for before joining. -->
  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Settings</h2></Card.Title>
      <Card.Description>The room owner can change these until the draft starts.</Card.Description>
    </Card.Header>
    <Card.Content>
      <SettingsSummary settings={room.settings} />
    </Card.Content>
  </Card.Root>
{:else}
  <h1 class={heading}>Room {room.code}</h1>
  <p>This draft is already in progress, so nobody new can join.</p>
  <p><a href={resolve("/")}>Back to the start</a></p>
{/if}
