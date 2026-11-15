<script lang="ts">
  import { resolve } from "$app/paths";
  import { STATUS_LABELS, type RoomSummary } from "#lib/rooms.ts";

  let { rooms, empty }: { rooms: RoomSummary[]; empty: string } = $props();
</script>

{#if rooms.length === 0}
  <p class="muted">{empty}</p>
{:else}
  <ul class="room-list">
    {#each rooms as room (room.code)}
      <li>
        <a href={resolve("/r/[code]", { code: room.code })}>
          <span class="code">{room.code}</span>
          <span class="muted">
            {STATUS_LABELS[room.status]} · {room.players}/{room.maxPlayers} players
            {#if room.isOwner}· You're the owner{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/if}
