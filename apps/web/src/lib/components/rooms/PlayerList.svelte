<script lang="ts">
  import type { RoomPlayer } from "@draft/api";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import { Badge } from "../ui/badge/index.ts";

  let {
    players,
    maxPlayers,
    online,
    showReady = false,
  }: {
    players: RoomPlayer[];
    maxPlayers: number;
    /** Who's connected. Unknown until the live connection is up, so nothing is marked until then. */
    online?: ReadonlySet<string>;
    /** Whether to show who's ready, in the lobby. */
    showReady?: boolean;
  } = $props();
</script>

<ul class="flex flex-col divide-y">
  {#each players as player (player.playerId)}
    <li class="flex items-center gap-2 py-2.5 first:pt-0">
      {#if online}
        <!-- Only an absence is worth a mark, as in the draft. -->
        {#if online.has(player.playerId)}
          <span class="sr-only">Online,</span>
        {:else}
          <span class="size-2 rounded-full bg-muted-foreground/50" title="Offline">
            <span class="sr-only">Offline,</span>
          </span>
        {/if}
      {/if}
      <PlayerSwatch color={player.color} class="size-4" />
      <span class="flex-1 [overflow-wrap:anywhere]">{player.displayName}</span>
      {#if player.isOwner}
        <Badge>Owner</Badge>
      {:else if showReady}
        <Badge variant={player.ready ? "secondary" : "outline"}>
          {player.ready ? "Ready" : "Not ready"}
        </Badge>
      {/if}
    </li>
  {/each}
  {#each { length: maxPlayers - players.length }, i (i)}
    <li class="py-2.5 text-muted-foreground italic last:pb-0">Open seat</li>
  {/each}
</ul>
