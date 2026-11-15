<script lang="ts">
  import type { RoomPlayer } from "@draft/api";

  let {
    players,
    maxPlayers,
    online,
  }: {
    players: RoomPlayer[];
    maxPlayers: number;
    /** Who's connected. Unknown until the live connection exists (#12), so no dots are shown. */
    online?: ReadonlySet<string>;
  } = $props();
</script>

<ul class="players">
  {#each players as player (player.playerId)}
    <li>
      {#if online}
        <span
          class="dot"
          class:on={online.has(player.playerId)}
          title={online.has(player.playerId) ? "Online" : "Offline"}
        ></span>
      {/if}
      <span class="name">{player.displayName}</span>
      {#if player.isOwner}<span class="badge">Owner</span>{/if}
    </li>
  {/each}
  {#each { length: maxPlayers - players.length }, i (i)}
    <li class="open-seat">Open seat</li>
  {/each}
</ul>
