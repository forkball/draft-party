<script lang="ts">
  import { MIN_PLAYERS, type RoomView } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import { listOf } from "#lib/format.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";

  /** The owner's button to start the draft, and what it's waiting for. */
  let {
    room,
    start,
    disabled = false,
    large = false,
  }: {
    room: RoomView;
    /** Missing until the live connection is up, so the button stays off. */
    start?: () => Promise<void>;
    disabled?: boolean;
    /** Sized for a screen across the room. */
    large?: boolean;
  } = $props();

  const enoughPlayers = $derived(room.players.length >= MIN_PLAYERS);
  const notReady = $derived(room.players.filter((p) => !p.ready).map((p) => p.displayName));

  let busy = $state(false);
  let error = $state("");

  async function run() {
    if (!start) return;
    busy = true;
    error = "";
    try {
      await start();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<Button
  size="lg"
  class={large ? "h-16 px-12 text-2xl" : "h-12 text-base"}
  disabled={disabled || busy || !enoughPlayers || notReady.length > 0 || !start}
  onclick={run}
>
  Start the draft
</Button>
<p class={["text-center text-muted-foreground", large ? "text-lg" : "text-sm"]}>
  {#if !enoughPlayers}
    You need at least {MIN_PLAYERS} players to start.
  {:else if notReady.length > 0}
    Waiting for {listOf(notReady)} to be ready.
  {:else if !start}
    Connecting to the room…
  {/if}
</p>
{#if error}<ErrorAlert message={error} />{/if}
