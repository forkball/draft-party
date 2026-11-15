<script lang="ts">
  import { MIN_PLAYERS, type RoomSettingsPatch, type RoomView } from "@draft/api";
  import { untrack } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import { changedSettings } from "#lib/settings.ts";
  import PlayerList from "./PlayerList.svelte";
  import SettingsFields from "./SettingsFields.svelte";
  import SettingsSummary from "./SettingsSummary.svelte";
  import ShareButton from "./ShareButton.svelte";

  let {
    room,
    shareUrl,
    updateSettings,
    leave,
    start,
    onchange,
    onleft,
  }: {
    room: RoomView;
    shareUrl: string;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
    leave: () => Promise<void>;
    /** Starts the draft. Missing until the live connection exists (#12), so the button stays off. */
    start?: () => Promise<void>;
    onchange: (room: RoomView) => void;
    onleft: () => void;
  } = $props();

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

<section class="card room-code" aria-label="Room code">
  <p class="muted">Room code</p>
  <p class="code">{room.code}</p>
  <div class="share"><ShareButton code={room.code} url={shareUrl} /></div>
</section>

<section class="card">
  <h2>Players ({room.players.length}/{room.maxPlayers})</h2>
  <PlayerList players={room.players} maxPlayers={room.maxPlayers} />
</section>

<section class="card">
  <h2>Settings</h2>
  {#if isOwner}
    <form onsubmit={save}>
      <SettingsFields bind:settings={draft} disabled={busy} />
      <button type="submit" class="secondary" disabled={busy || !dirty}>Save settings</button>
    </form>
  {:else}
    <SettingsSummary settings={room.settings} />
    <p class="muted">Only the room owner can change these.</p>
  {/if}
</section>

{#if error}<p class="error" role="alert">{error}</p>{/if}

{#if isOwner}
  <button
    type="button"
    class="start"
    disabled={busy || !enoughPlayers || !start}
    onclick={() => start && run(start)}
  >
    Start the draft
  </button>
  <p class="muted center">
    {#if !enoughPlayers}
      You need at least {MIN_PLAYERS} players to start.
    {:else if !start}
      Starting the draft isn't available yet.
    {/if}
  </p>
{:else}
  <p class="muted center">Waiting for the owner to start the draft.</p>
  <button
    type="button"
    class="link"
    disabled={busy}
    onclick={() =>
      run(async () => {
        await leave();
        onleft();
      })}
  >
    Leave room
  </button>
{/if}
