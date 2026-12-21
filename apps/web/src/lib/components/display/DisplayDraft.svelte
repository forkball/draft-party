<script lang="ts">
  import type { DraftArtists, DraftView, PlayerColor } from "@draft/api";
  import { tierLabel } from "@draft/festival";
  import { listOf, money } from "#lib/format.ts";
  import type { DisplayBid } from "#lib/display/display.svelte.ts";
  import { playEachLot, samplePlayer } from "#lib/samples/player.svelte.ts";
  import Countdown from "../draft/Countdown.svelte";
  import RoundTrack from "../draft/RoundTrack.svelte";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import SampleStatus from "../samples/SampleStatus.svelte";
  import DisplayPlayers from "./DisplayPlayers.svelte";

  /** How many of the lot's bids the board lists: as many as fit beside the artist. */
  const BIDS_SHOWN = 6;

  /**
   * The draft on a shared display, as nobody in particular sees it, laid out for a screen across
   * the room: the artist up for auction, the high bid and the countdown across the top with
   * every bid beside them, and every player's lineup underneath. It plays each artist while
   * `sound` is on, and phones in a room with a display play nothing.
   */
  let {
    view,
    artists,
    serverOffset,
    bids,
    announcement,
    colors = {},
    sound,
  }: {
    view: DraftView;
    artists: DraftArtists;
    serverOffset: number;
    /** The lot's bids, newest first. */
    bids: readonly DisplayBid[];
    /** What happened last, for the break between artists. */
    announcement?: string;
    colors?: Readonly<Record<string, PlayerColor | null>>;
    sound: boolean;
  } = $props();

  // A big room's two rows of player cards leave less height for the artist.
  const dense = $derived(view.order.length > 4);
  const lot = $derived(view.lot);
  const artist = $derived(lot ? artists[lot.artistId] : undefined);
  const name = (id: string) => view.players[id]?.name ?? "Someone";
  const color = (id: string) => colors[id] ?? null;

  playEachLot(
    samplePlayer,
    () => (view.phase === "complete" ? undefined : lot?.artistId),
    () => sound,
  );
</script>

{#snippet who(playerId: string)}
  <span class="inline-flex items-center gap-2"
    ><PlayerSwatch color={color(playerId)} class="size-5" />{name(playerId)}</span
  >
{/snippet}

<div class="flex flex-1 flex-col gap-4">
  <!-- The bids beside the artist on a landscape screen, under it on a portrait one. -->
  <div class="grid grid-cols-[3fr_1fr] gap-4 portrait:grid-cols-1">
    <div
      class={[
        "flex min-w-0 flex-col rounded-xl border bg-card",
        dense ? "gap-3 px-6 py-4" : "gap-5 p-6",
      ]}
    >
      <RoundTrack {view} {artists} {colors} />

      {#if view.phase === "complete"}
        <div class="flex flex-1 flex-col justify-center py-6">
          <h2 class="text-7xl font-black tracking-tight">The draft is over</h2>
          <p class="mt-3 text-3xl text-muted-foreground">Voting is next, on your phones.</p>
        </div>
      {:else if !lot}
        <section
          aria-label="Between artists"
          class="flex flex-1 flex-col justify-center gap-6 py-6"
        >
          <p class="text-5xl leading-tight font-bold">
            {announcement ?? "The next artist is coming up."}
          </p>
          {#if view.nextLotAt !== null}
            <Countdown
              deadline={view.nextLotAt}
              {serverOffset}
              durationMs={view.settings.lotBreakMs}
              label="Next artist in"
              large
            />
          {/if}
        </section>
      {:else}
        <section
          aria-label="Up for auction"
          class={["flex flex-1 flex-col justify-between", dense ? "gap-3" : "gap-6"]}
        >
          <!-- The high bid stays top right; a portrait screen makes room for it with smaller type. -->
          <div class="flex items-start justify-between gap-8 portrait:gap-6">
            <div class="flex min-w-0 flex-col gap-3">
              <p class="text-2xl font-semibold tracking-widest text-muted-foreground uppercase">
                {tierLabel(lot.tier)}
              </p>
              <h2
                class={[
                  "leading-none font-black tracking-tight [overflow-wrap:anywhere]",
                  dense ? "text-6xl portrait:text-5xl" : "text-8xl portrait:text-5xl",
                ]}
              >
                {artist?.name ?? "Unknown artist"}<span class="sr-only"
                  >, {tierLabel(lot.tier)}</span
                >
              </h2>
              <!-- The sound toggle at the top is the screen's one control: a play button here is too small to reach from across the room. -->
              <SampleStatus artistId={lot.artistId} class="min-w-0 text-base" />
            </div>
            <div class="flex shrink-0 flex-col items-end gap-2 text-right">
              {#if lot.highBid}
                <p
                  class="flex items-center gap-3 text-2xl font-semibold tracking-widest text-muted-foreground uppercase portrait:gap-2 portrait:text-base portrait:tracking-wider"
                >
                  High bid · <span class="text-foreground">{@render who(lot.highBid.playerId)}</span
                  >
                </p>
                {#key lot.highBid.amount}
                  <p
                    class={[
                      "inline-flex items-start leading-none font-black tracking-tighter text-primary tabular-nums motion-safe:animate-in motion-safe:duration-300 motion-safe:zoom-in-110",
                      dense
                        ? "text-[6rem] portrait:text-[4rem]"
                        : "text-[10rem] portrait:text-[5rem]",
                    ]}
                  >
                    <span
                      class={[
                        "mr-1 font-extrabold",
                        "mt-4 text-6xl portrait:mt-2 portrait:text-4xl",
                      ]}>$</span
                    >{lot.highBid.amount}
                  </p>
                {/key}
              {:else}
                <p
                  class="text-2xl font-semibold tracking-widest text-muted-foreground uppercase portrait:text-base portrait:tracking-wider"
                >
                  Opening offer from
                </p>
                <p class="text-5xl font-bold portrait:text-3xl">{@render who(lot.openerId)}</p>
              {/if}
            </div>
          </div>
          {#if lot.skipped.length > 0}
            <p class="text-xl text-muted-foreground">
              Skipped by {listOf(lot.skipped.map(name))}
            </p>
          {/if}
          <Countdown
            deadline={lot.deadline}
            {serverOffset}
            durationMs={lot.phase === "opening"
              ? view.settings.openTimeoutMs
              : view.settings.bidTimeoutMs}
            label={lot.phase === "opening" ? "Opening offer due in" : "Bidding ends in"}
            large
          />
        </section>
      {/if}
    </div>

    <section aria-label="Bids" class="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-5">
      <h2 class="text-xl font-semibold tracking-widest text-muted-foreground uppercase">Bids</h2>
      {#if lot && bids.length > 0}
        <!-- Under the artist, on a portrait screen, the last few in one row, so the lineups keep their room. -->
        <ol
          class="flex flex-col divide-y portrait:flex-row portrait:items-baseline portrait:gap-8 portrait:divide-y-0 portrait:[&>li:nth-child(n+4)]:hidden"
        >
          {#each bids.slice(0, BIDS_SHOWN) as bid, i (`${bid.playerId}-${bid.amount}`)}
            <li
              class={[
                "flex items-center gap-3 py-2.5",
                i === 0 ? "text-3xl font-bold" : "text-xl text-muted-foreground",
              ]}
            >
              <PlayerSwatch color={color(bid.playerId)} class="size-4" />
              <span class="min-w-0 flex-1 truncate">{name(bid.playerId)}</span>
              <span class="font-mono tabular-nums">{money(bid.amount)}</span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="text-xl text-muted-foreground">
          {lot ? "No bids yet." : "Bids on the next artist show here."}
        </p>
      {/if}
    </section>
  </div>

  <DisplayPlayers {view} {artists} {colors} {dense} />
</div>
