<script lang="ts">
  import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
  import { resolve } from "$app/paths";
  import GlobeIcon from "@lucide/svelte/icons/globe";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import LockIcon from "@lucide/svelte/icons/lock";
  import TrophyIcon from "@lucide/svelte/icons/trophy";
  import { errorMessage } from "#lib/errors.ts";
  import { genresLabel, shortGenres } from "#lib/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";

  let { load }: { load: () => Promise<HistoryResponse> } = $props();

  const history = $derived(load());
  const names = new Intl.ListFormat("en", { type: "conjunction" });

  /** The other players, by the names they used in that room. */
  function opponents(room: HistoryRoom): string {
    const others = room.players.filter((name) => name !== room.displayName);
    return others.length > 0 ? `With ${names.format(others)}` : "";
  }

  const ordinals = new Intl.PluralRules("en", { type: "ordinal" });
  const suffixes: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };

  /** Only your place, so the outcome stays short beside the genres. */
  function placed({ place, tied }: PickOutcome): string {
    const ordinal = `${place}${suffixes[ordinals.select(place)]}`;
    return tied ? `Tied for ${ordinal}` : ordinal;
  }

  /** Short, so the line stays one line: the year only when it isn't this one. */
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
    <dl class="grid grid-cols-2 gap-2 text-center">
      {#each [{ label: "Drafts", value: totals.drafts, trophy: false }, { label: "Wins", value: totals.wins, trophy: true }] as stat (stat.label)}
        <div class="flex flex-col rounded-xl bg-card px-2 py-3 ring-1 ring-foreground/10">
          <dt class="text-xs text-muted-foreground">{stat.label}</dt>
          <dd class="order-first font-mono text-2xl font-semibold tabular-nums">
            {#if stat.trophy}<TrophyIcon
                class="mr-1 inline size-5 align-[-2px] text-muted-foreground"
                aria-hidden="true"
              />{/if}{stat.value}
          </dd>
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
          {@const won = room.playersPick?.place === 1}
          {@const genres = shortGenres(room.genres)}
          <li>
            <!-- The vote page is the room once its draft is over: lineups, ballot and results. -->
            <!-- Every card is two lines on each side, cut short rather than wrapped, so they're all the same height. -->
            <a
              href={resolve("/vote/[code]", { code: room.code })}
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl bg-card px-4 py-3 text-sm text-card-foreground shadow-xs ring-1 ring-foreground/10 transition-colors hover:bg-muted hover:no-underline"
            >
              <span class="flex min-w-0 flex-col">
                <span class="flex min-w-0 items-center gap-1.5">
                  <span class="shrink-0 font-mono text-base font-semibold tracking-widest"
                    >{room.code}</span
                  >
                  {#if room.visibility === "public"}
                    <GlobeIcon class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span class="sr-only">Public</span>
                  {:else}
                    <LockIcon class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span class="sr-only">Private</span>
                  {/if}
                  <!-- The count sits outside the cut, so a long list still says how many it hides. -->
                  <span
                    class="flex min-w-0 text-xs text-muted-foreground"
                    title={genresLabel(room.genres)}
                  >
                    <span class="sr-only">Genres:</span>
                    <span class="truncate">{genres.label}</span>
                    {#if genres.more > 0}
                      <span class="ml-1 shrink-0">+{genres.more}</span>
                    {/if}
                  </span>
                </span>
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
                    />{/if}{#if room.playersPick}{placed(room.playersPick)}{:else}Voting open{/if}
                </span>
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
