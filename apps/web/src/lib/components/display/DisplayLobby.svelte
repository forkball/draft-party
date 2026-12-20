<script lang="ts">
  import { MIN_PLAYERS, type RoomView } from "@draft/api";
  import { listOf } from "#lib/format.ts";
  import PlayerList from "../rooms/PlayerList.svelte";
  import * as Card from "../ui/card/index.ts";

  /** The lobby on a shared display: how to join, and who has. */
  let { room, joinUrl }: { room: RoomView; joinUrl: string } = $props();

  const owner = $derived(room.players.find((p) => p.isOwner)?.displayName ?? "the owner");
  const notReady = $derived(room.players.filter((p) => !p.ready).map((p) => p.displayName));
</script>

<div class="grid gap-6 lg:grid-cols-2">
  <Card.Root>
    <Card.Content class="flex flex-col items-center gap-3 py-6 text-center">
      <p class="text-muted-foreground">Join on your phone at</p>
      <p class="text-2xl font-semibold break-all">{joinUrl}</p>
      <p class="mt-4 text-muted-foreground">Room code</p>
      <p class="font-mono text-7xl leading-none font-bold tracking-[0.15em]">{room.code}</p>
    </Card.Content>
  </Card.Root>
  <Card.Root>
    <Card.Header>
      <Card.Title
        ><h2 class="text-2xl">Players ({room.players.length}/{room.maxPlayers})</h2></Card.Title
      >
    </Card.Header>
    <Card.Content class="flex flex-col gap-4 text-lg">
      <PlayerList players={room.players} maxPlayers={room.maxPlayers} showReady />
      <p class="text-muted-foreground" role="status">
        {#if room.players.length < MIN_PLAYERS}
          Waiting for at least {MIN_PLAYERS} players.
        {:else if notReady.length > 0}
          Waiting for {listOf(notReady)} to be ready.
        {:else}
          Everyone's ready. Waiting for {owner} to start the draft.
        {/if}
      </p>
    </Card.Content>
  </Card.Root>
</div>
