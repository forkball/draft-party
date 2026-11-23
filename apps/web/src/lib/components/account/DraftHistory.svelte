<script lang="ts">
  import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
  import { resolve } from "$app/paths";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";

  let { load }: { load: () => Promise<HistoryResponse> } = $props();

  const history = $derived(load());
  const names = new Intl.ListFormat("en", { type: "conjunction" });

  /** The other players, by the names they used in that room. */
  function opponents(room: HistoryRoom): string {
    const others = room.players.filter((name) => name !== room.displayName);
    return others.length > 0 ? `With ${names.format(others)}` : "";
  }

  /** The players' pick, worded as on the home page's recent results. */
  function playersOutcome({ winners, youWon }: PickOutcome): string {
    if (youWon) return winners.length > 1 ? "You shared the win" : "You won";
    if (winners.length > 1) return `${names.format(winners)} shared the win`;
    return `${winners[0]} won`;
  }

  /** Only worth a mention when it's yours. */
  function crowdOutcome(pick: PickOutcome | null): string | null {
    if (!pick?.youWon) return null;
    return pick.winners.length > 1 ? "Shared the crowd pick" : "Won the crowd pick";
  }

  const drafted = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
</script>

<section class="flex flex-col gap-3" aria-labelledby="history-heading">
  <h2 id="history-heading" class="text-lg font-semibold">Your drafts</h2>
  {#await history}
    <div class="flex justify-center py-8" role="status">
      <LoaderCircleIcon class="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <span class="sr-only">Loading your drafts…</span>
    </div>
  {:then { totals, rooms }}
    <dl class="grid grid-cols-3 gap-2 text-center">
      {#each [{ label: "Drafts", value: totals.drafts }, { label: "Players' pick wins", value: totals.playersPickWins }, { label: "Crowd pick wins", value: totals.crowdPickWins }] as stat (stat.label)}
        <div class="flex flex-col-reverse rounded-xl bg-card px-2 py-3 ring-1 ring-foreground/10">
          <dt class="text-xs text-muted-foreground">{stat.label}</dt>
          <dd class="font-mono text-2xl font-semibold tabular-nums">{stat.value}</dd>
        </div>
      {/each}
    </dl>

    {#if rooms.length === 0}
      <p class="text-sm text-muted-foreground">
        Your finished drafts show here, on any device you sign in on.
      </p>
    {:else}
      <ul class="flex flex-col gap-2">
        {#each rooms as room (room.code)}
          {@const won = room.playersPick?.youWon}
          {@const crowd = crowdOutcome(room.crowdPick)}
          <li>
            <!-- The vote page is the room once its draft is over: lineups, ballot and results. -->
            <a
              href={resolve("/vote/[code]", { code: room.code })}
              class="flex items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 text-card-foreground shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted hover:no-underline"
            >
              <span class="flex min-w-0 flex-col">
                <span class="font-mono font-semibold tracking-widest">{room.code}</span>
                <span class="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {opponents(room)}
                </span>
              </span>
              <span class="flex flex-col items-end text-right text-sm text-muted-foreground">
                <span class:font-semibold={won} class:text-foreground={won}>
                  {#if won}<TrophyIcon
                      class="mr-1 inline size-4 align-[-3px]"
                      aria-hidden="true"
                    />{/if}{#if room.playersPick}{playersOutcome(room.playersPick)}{:else}Voting
                    open{/if}
                </span>
                {#if crowd}<span class="font-semibold text-foreground"
                    ><TrophyIcon
                      class="mr-1 inline size-4 align-[-3px]"
                      aria-hidden="true"
                    />{crowd}</span
                  >{/if}
                <span class="whitespace-nowrap">{drafted(room.draftedAt)}</span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {:catch error}
    <ErrorAlert message={errorMessage(error)} />
  {/await}
</section>
