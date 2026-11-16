<script lang="ts">
  import type { RoomView } from "@draft/api";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { ApiError, rooms } from "#lib/api.ts";
  import ErrorAlert from "#lib/components/ErrorAlert.svelte";
  import JoinRoomForm from "#lib/components/JoinRoomForm.svelte";
  import Lobby from "#lib/components/Lobby.svelte";
  import { errorMessage } from "#lib/errors.ts";

  // Until the live connection exists (#12), the lobby asks for the room this often.
  const REFRESH_MS = 3000;
  const heading = "text-2xl font-bold tracking-tight";

  const code = $derived(page.params.code!.toUpperCase());
  const api = rooms();

  let room = $state<RoomView>();
  let error = $state<unknown>();

  async function refresh() {
    try {
      room = await api.get(code);
      error = undefined;
    } catch (e) {
      // Keep showing the last room through a blip, unless the room is gone.
      if (!room || (e instanceof ApiError && e.code === "room_not_found")) error = e;
    }
  }

  $effect(() => {
    void code;
    room = undefined;
    error = undefined;
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, REFRESH_MS);
    const onVisible = () => !document.hidden && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  });
</script>

<svelte:head>
  <title>Room {code} · Draft Party</title>
</svelte:head>

{#if error}
  <h1 class={heading}>Room {code}</h1>
  <ErrorAlert message={errorMessage(error)} />
  <p><a href={resolve("/")}>Back to the start</a></p>
{:else if !room}
  <p class="text-muted-foreground">Loading room…</p>
{:else if room.you?.joined && room.status === "lobby"}
  <h1 class="sr-only">Room {room.code}</h1>
  <Lobby
    {room}
    shareUrl={page.url.href}
    updateSettings={(patch) => api.updateSettings(code, patch)}
    leave={() => api.leave(code)}
    onchange={(updated) => (room = updated)}
    onleft={() => goto(resolve("/"))}
  />
{:else if room.you?.joined}
  <h1 class={heading}>Room {room.code}</h1>
  <p>The draft has started. The draft screen is on its way.</p>
{:else if room.status === "lobby"}
  <h1 class={heading}>Room {room.code}</h1>
  <JoinRoomForm
    {room}
    join={(displayName) => api.join(code, { displayName })}
    onjoined={(updated) => (room = updated)}
  />
{:else}
  <h1 class={heading}>Room {room.code}</h1>
  <p>This draft is already in progress, so nobody new can join.</p>
  <p><a href={resolve("/")}>Back to the start</a></p>
{/if}
