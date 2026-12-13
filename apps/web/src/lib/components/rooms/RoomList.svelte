<script lang="ts">
  import { resolve } from "$app/paths";
  import type { RoomSummary } from "@draft/api";
  import { STATUS_LABELS } from "#lib/rooms/status.ts";

  let { rooms, empty }: { rooms: RoomSummary[]; empty: string } = $props();
</script>

{#if rooms.length === 0}
  <p class="text-sm text-muted-foreground">{empty}</p>
{:else}
  <ul class="flex flex-col gap-2">
    {#each rooms as room (room.code)}
      <li>
        <a
          href={resolve("/r/[code]", { code: room.code })}
          class="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 text-card-foreground shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted hover:no-underline"
        >
          <span class="font-mono font-semibold tracking-widest">{room.code}</span>
          <span class="text-right text-sm text-muted-foreground">
            {STATUS_LABELS[room.status]} · {room.players}/{room.maxPlayers} players
            {#if room.isOwner}· You're the owner{/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
{/if}
