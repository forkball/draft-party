<script lang="ts">
  import type { FinishedRoomSummary } from "@draft/api";
  import { resolve } from "$app/paths";
  import TrophyIcon from "@lucide/svelte/icons/trophy";

  let { rooms }: { rooms: FinishedRoomSummary[] } = $props();

  const names = new Intl.ListFormat("en", { type: "conjunction" });

  /** Who won the players' pick, the result everyone in the room gets. */
  function outcome({ winners, youWon }: FinishedRoomSummary): string {
    if (youWon) return winners.length > 1 ? "You shared the win" : "You won";
    if (winners.length > 1) return `${names.format(winners)} shared the win`;
    return `${winners[0]} won`;
  }

  const ended = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
</script>

<ul class="flex flex-col gap-2">
  {#each rooms as room (room.code)}
    <li>
      <a
        href={resolve("/vote/[code]", { code: room.code })}
        class="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 text-card-foreground shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted hover:no-underline"
      >
        <span class="shrink-0 font-mono font-semibold tracking-widest">{room.code}</span>
        <span class="text-right text-sm text-muted-foreground">
          <span class:font-semibold={room.youWon} class:text-foreground={room.youWon}>
            {#if room.youWon}<TrophyIcon
                class="mr-1 inline size-4 align-[-3px]"
                aria-hidden="true"
              />{/if}{outcome(room)}
          </span>
          <!-- Kept whole, so a long outcome wraps before the date does. -->
          <span class="whitespace-nowrap">· Ended {ended(room.votingEndedAt)}</span>
        </span>
      </a>
    </li>
  {/each}
</ul>
