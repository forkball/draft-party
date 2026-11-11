<script lang="ts">
  import { resolve } from "$app/paths";
  import { STATUS_LABELS, type RoomSummary } from "#lib/rooms.ts";

  let { rooms, empty }: { rooms: RoomSummary[]; empty: string } = $props();
</script>

{#if rooms.length === 0}
  <p>{empty}</p>
{:else}
  <ul>
    {#each rooms as room (room.code)}
      <li>
        <a href={resolve("/r/[code]", { code: room.code })}>{room.code}</a>
        · {STATUS_LABELS[room.status]} · {room.players}/{room.maxPlayers} players
        {#if room.isOwner}· You're the owner{/if}
      </li>
    {/each}
  </ul>
{/if}
