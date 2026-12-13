<script lang="ts">
  import type { RoomPlayer } from "@draft/api";
  import { cn } from "#lib/components/ui/shadcn.ts";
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
    /** Who's connected. Unknown until the live connection is up, so no dots are shown until then. */
    online?: ReadonlySet<string>;
    /** Whether to show who's ready, in the lobby. */
    showReady?: boolean;
  } = $props();
</script>

<ul class="flex flex-col divide-y">
  {#each players as player (player.playerId)}
    <li class="flex items-center gap-2 py-2.5 first:pt-0">
      {#if online}
        <span
          class={cn("size-2 rounded-full bg-border", online.has(player.playerId) && "bg-online")}
          title={online.has(player.playerId) ? "Online" : "Offline"}
        ></span>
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
