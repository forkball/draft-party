<script lang="ts">
  import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
  import { listOf, ordinal, shortDate } from "#lib/format.ts";
  import { resolve } from "$app/paths";
  import GlobeIcon from "@lucide/svelte/icons/globe";
  import LockIcon from "@lucide/svelte/icons/lock";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import HistoryFilters from "./HistoryFilters.svelte";
  import Tile from "../ui/Tile.svelte";
  import RoomCode from "../rooms/RoomCode.svelte";
  import Outcome from "../rooms/Outcome.svelte";
  import Loading from "../ui/Loading.svelte";

  let { load }: { load: () => Promise<HistoryResponse> } = $props();

  const history = $derived(load());

  /** The other players, by the names they used in that room. */
  function opponents(room: HistoryRoom): string {
    const others = room.players.filter((name) => name !== room.displayName);
    return others.length > 0 ? `With ${listOf(others)}` : "";
  }

  /** Only your place, so the outcome stays short beside the genres. */
  function placed({ place, tied }: PickOutcome): string {
    return tied ? `Tied for ${ordinal(place)}` : ordinal(place);
  }
</script>

<section class="flex flex-col gap-3" aria-labelledby="history-heading">
  <h2 id="history-heading" class="text-lg font-semibold">Your drafts</h2>
  {#await history}
    <Loading label="Loading your drafts…" />
  {:then { totals, rooms }}
    <dl class="grid grid-cols-2 gap-2 text-center">
      {#each [{ label: "Drafts", value: totals.drafts, trophy: false }, { label: "Wins", value: totals.wins, trophy: true }] as stat (stat.label)}
        <Tile class="flex flex-col px-2 shadow-none">
          <dt class="text-xs text-muted-foreground">{stat.label}</dt>
          <dd class="order-first font-mono text-2xl font-semibold tabular-nums">
            {#if stat.trophy}<TrophyIcon
                class="mr-1 inline size-5 align-[-2px] text-muted-foreground"
                aria-hidden="true"
              />{/if}{stat.value}
          </dd>
        </Tile>
      {/each}
    </dl>

    {#if rooms.length === 0}
      <p class="text-sm text-muted-foreground">
        Your finished drafts show here, on any device you sign in on.
      </p>
    {:else}
      <ul class="flex flex-col gap-2">
        {#each rooms as room (room.code)}
          {@const won = room.result?.place === 1}
          <li>
            <!-- The vote page is the room once its draft is over: lineups, ballot and results. -->
            <!-- Every card is two lines on each side, cut short rather than wrapped, so they're all the same height. -->
            <Tile
              href={resolve("/vote/[code]", { code: room.code })}
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-sm"
            >
              <span class="flex min-w-0 flex-col">
                <span class="flex min-w-0 items-center gap-1.5">
                  <RoomCode code={room.code} class="text-base" />
                  {#if room.visibility === "public"}
                    <GlobeIcon class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span class="sr-only">Public</span>
                  {:else}
                    <LockIcon class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span class="sr-only">Private</span>
                  {/if}
                  <HistoryFilters genres={room.genres} decades={room.decades} />
                </span>
                <span class="truncate text-muted-foreground" title={opponents(room)}>
                  {opponents(room)}
                </span>
              </span>
              <span class="flex max-w-[60vw] min-w-0 flex-col items-end text-muted-foreground">
                <Outcome {won} class="max-w-full truncate">
                  {#if room.result}{placed(room.result)}{:else}Voting open{/if}
                </Outcome>
                <span class="whitespace-nowrap">{shortDate(room.draftedAt)}</span>
              </span>
            </Tile>
          </li>
        {/each}
      </ul>
    {/if}
  {:catch error}
    <ErrorAlert message={errorMessage(error)} />
  {/await}
</section>
