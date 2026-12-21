<script lang="ts">
  import { MIN_PLAYERS, type RoomView } from "@draft/api";
  import { listOf } from "#lib/format.ts";
  import { colorValue } from "#lib/players/colors.ts";
  import { Badge } from "../ui/badge/index.ts";

  /** The lobby on a shared display: how to join, big enough to read across the room, and who has. */
  let {
    room,
    joinUrl,
    hosting = false,
  }: {
    room: RoomView;
    joinUrl: string;
    /** The owner hosts from this display, and starts the draft from its controls. */
    hosting?: boolean;
  } = $props();

  const owner = $derived(room.players.find((p) => p.isOwner)?.displayName ?? "the owner");
  const notReady = $derived(room.players.filter((p) => !p.ready).map((p) => p.displayName));
</script>

<!-- Side by side on a landscape screen; stacked on a portrait one, the code above the players. -->
<div
  class="grid flex-1 grid-cols-[2fr_3fr] gap-6 portrait:grid-cols-1 portrait:grid-rows-[auto_1fr]"
>
  <section
    aria-label="How to join"
    class="flex flex-col items-center justify-center gap-4 rounded-xl border bg-card p-8 text-center"
  >
    <p class="text-2xl text-muted-foreground">Room code</p>
    <p class="font-mono text-[9rem] leading-none font-black tracking-[0.1em]">{room.code}</p>
    <p class="mt-6 text-2xl text-muted-foreground">Join on your phone at</p>
    <p class="text-3xl font-semibold break-all">{joinUrl}</p>
  </section>

  <section aria-label="Players" class="flex flex-col gap-5 rounded-xl border bg-card p-8">
    <h2 class="text-4xl font-bold">Players ({room.players.length}/{room.maxPlayers})</h2>
    <ul class="grid flex-1 auto-rows-fr grid-cols-2 gap-4">
      {#each room.players as player (player.playerId)}
        <li
          class="flex items-center gap-3 rounded-xl border border-l-[12px] px-5 py-3 portrait:flex-col portrait:items-start portrait:justify-center"
          style:border-left-color={colorValue(player.color)}
        >
          <span class="min-w-0 flex-1 truncate text-4xl font-bold">{player.displayName}</span>
          {#if player.isOwner}
            <Badge class="text-lg">Owner</Badge>
          {:else}
            <Badge variant={player.ready ? "secondary" : "outline"} class="text-lg">
              {player.ready ? "Ready" : "Not ready"}
            </Badge>
          {/if}
        </li>
      {/each}
      {#each { length: room.maxPlayers - room.players.length }, i (i)}
        <li
          class="flex items-center rounded-xl border-2 border-dashed px-5 py-3 text-3xl text-muted-foreground/60 italic"
        >
          Open seat
        </li>
      {/each}
    </ul>
    <p class="text-2xl text-muted-foreground" role="status">
      {#if room.players.length < MIN_PLAYERS}
        Waiting for at least {MIN_PLAYERS} players.
      {:else if notReady.length > 0}
        Waiting for {listOf(notReady)} to be ready.
      {:else if hosting}
        Everyone's ready.
      {:else}
        Everyone's ready. Waiting for {owner} to start the draft.
      {/if}
    </p>
  </section>
</div>
