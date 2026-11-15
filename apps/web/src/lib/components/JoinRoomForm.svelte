<script lang="ts">
  import type { RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/display-name.ts";
  import { errorMessage } from "#lib/errors.ts";

  let {
    room,
    join,
    onjoined,
  }: {
    room: RoomView;
    join: (displayName: string) => Promise<RoomView>;
    onjoined: (room: RoomView) => void;
  } = $props();

  let displayName = $state(loadDisplayName());
  let busy = $state(false);
  let error = $state("");

  const full = $derived(room.players.length >= room.maxPlayers);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      saveDisplayName(displayName);
      onjoined(await join(displayName));
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<form class="card" onsubmit={submit} aria-labelledby="join-room-heading">
  <h2 id="join-room-heading">Join this room</h2>
  <p class="muted">
    {room.players.length} of {room.maxPlayers} players:
    {room.players.map((p) => p.displayName).join(", ")}
  </p>
  {#if full}
    <p class="error" role="alert">This room is full.</p>
  {:else}
    <label>
      Your name
      <input bind:value={displayName} required maxlength="24" autocomplete="nickname" />
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit" disabled={busy}>{busy ? "Joining…" : "Join"}</button>
  {/if}
</form>
