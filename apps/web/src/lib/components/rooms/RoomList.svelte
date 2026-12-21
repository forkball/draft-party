<script lang="ts">
  import { resolve } from "$app/paths";
  import type { RoomSummary } from "@draft/api";
  import { STATUS_LABELS } from "#lib/rooms/status.ts";
  import Tile from "../ui/Tile.svelte";
  import RoomCode from "./RoomCode.svelte";

  let { rooms, empty }: { rooms: RoomSummary[]; empty: string } = $props();
</script>

{#if rooms.length === 0}
  <p class="text-sm text-muted-foreground">{empty}</p>
{:else}
  <ul class="flex flex-col gap-2">
    {#each rooms as room (room.code)}
      <li>
        <Tile
          href={room.hosting
            ? resolve("/r/[code]/display", { code: room.code })
            : resolve("/r/[code]", { code: room.code })}
          class="flex items-center justify-between gap-3"
        >
          <RoomCode code={room.code} />
          <span class="text-right text-sm text-muted-foreground">
            {STATUS_LABELS[room.status]} · {room.players}/{room.maxPlayers} players
            {#if room.hosting}· You're hosting{:else if room.isOwner}· You're the owner{/if}
          </span>
        </Tile>
      </li>
    {/each}
  </ul>
{/if}
