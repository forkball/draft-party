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

  /** Short, so it fits beside a crowd pick tag: the year only when it isn't this one. */
  function drafted(iso: string): string {
    const date = new Date(iso);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
    });
  }
</script>

<section class="flex flex-col gap-3" aria-labelledby="history-heading">
  <h2 id="history-heading" class="text-lg font-semibold">Your drafts</h2>
  {#await history}
    <div class="flex justify-center py-8" role="status">
      <LoaderCircleIcon class="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      <span class="sr-only">Loading your drafts…</span>
    </div>
  {:then { totals, rooms }}
    <div class="grid grid-cols-3 gap-2 text-center">
      <dl class="flex flex-col rounded-xl bg-card px-2 py-3 ring-1 ring-foreground/10">
        <dt class="text-xs text-muted-foreground">Drafts</dt>
        <dd class="order-first font-mono text-2xl font-semibold tabular-nums">{totals.drafts}</dd>
      </dl>
      <!-- One box for both picks: they're two ways of winning the same thing. -->
      <dl
        class="col-span-2 grid grid-cols-2 divide-x rounded-xl bg-card py-3 ring-1 ring-foreground/10"
        aria-label="Wins"
      >
        {#each [{ label: "Players' pick wins", value: totals.playersPickWins }, { label: "Crowd pick wins", value: totals.crowdPickWins }] as stat (stat.label)}
          <div class="flex flex-col px-2">
            <dt class="text-xs text-muted-foreground">{stat.label}</dt>
            <dd class="order-first font-mono text-2xl font-semibold tabular-nums">
              <TrophyIcon
                class="mr-1 inline size-5 align-[-2px] text-muted-foreground"
                aria-hidden="true"
              />{stat.value}
            </dd>
          </div>
        {/each}
      </dl>
    </div>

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
            <!-- Every card is two lines on each side, cut short rather than wrapped, so they're all the same height. -->
            <a
              href={resolve("/vote/[code]", { code: room.code })}
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl bg-card px-4 py-3 text-sm text-card-foreground shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted hover:no-underline"
            >
              <span class="flex min-w-0 flex-col">
                <span class="font-mono text-base font-semibold tracking-widest">{room.code}</span>
                <span class="truncate text-muted-foreground" title={opponents(room)}>
                  {opponents(room)}
                </span>
              </span>
              <span class="flex max-w-[60vw] min-w-0 flex-col items-end text-muted-foreground">
                <span
                  class="max-w-full truncate"
                  class:font-semibold={won}
                  class:text-foreground={won}
                >
                  {#if won}<TrophyIcon
                      class="mr-1 inline size-4 align-[-3px]"
                      aria-hidden="true"
                    />{/if}{#if room.playersPick}{playersOutcome(room.playersPick)}{:else}Voting
                    open{/if}
                </span>
                <span class="flex items-center gap-1.5 whitespace-nowrap">
                  {#if crowd}
                    <span
                      class="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 text-xs font-semibold text-foreground"
                      title={crowd}
                    >
                      <TrophyIcon class="size-3" aria-hidden="true" />
                      <span aria-hidden="true">Crowd pick</span>
                      <span class="sr-only">{crowd}</span>
                    </span>
                  {/if}
                  {drafted(room.draftedAt)}
                </span>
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
