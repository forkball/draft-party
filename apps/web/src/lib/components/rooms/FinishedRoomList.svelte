<script lang="ts">
  import type { FinishedRoomSummary } from "@draft/api";
  import { listOf, shortDate } from "#lib/format.ts";
  import { resolve } from "$app/paths";
  import Tile from "../ui/Tile.svelte";
  import RoomCode from "./RoomCode.svelte";
  import Outcome from "./Outcome.svelte";

  let { rooms }: { rooms: FinishedRoomSummary[] } = $props();

  /** Who won the vote. */
  function outcome({ winners, youWon }: FinishedRoomSummary): string {
    if (youWon) return winners.length > 1 ? "You shared the win" : "You won";
    if (winners.length > 1) return `${listOf(winners)} shared the win`;
    return `${winners[0]} won`;
  }
</script>

<ul class="flex flex-col gap-2">
  {#each rooms as room (room.code)}
    <li>
      <Tile
        href={resolve("/vote/[code]", { code: room.code })}
        class="flex items-center justify-between gap-3"
      >
        <RoomCode code={room.code} />
        <span class="text-right text-sm text-muted-foreground">
          <Outcome won={room.youWon}>{outcome(room)}</Outcome>
          <!-- Kept whole, so a long outcome wraps before the date does. -->
          <span class="whitespace-nowrap">· Ended {shortDate(room.votingEndedAt)}</span>
        </span>
      </Tile>
    </li>
  {/each}
</ul>
