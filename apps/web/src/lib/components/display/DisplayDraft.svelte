<script lang="ts">
  import type { DraftArtists, DraftView, PlayerColor } from "@draft/api";
  import { tierLabel } from "@draft/festival";
  import { minBid } from "@draft/game";
  import { listOf, money } from "#lib/format.ts";
  import type { DisplayBid } from "#lib/display/display.svelte.ts";
  import { playEachLot, samplePlayer } from "#lib/samples/player.svelte.ts";
  import Countdown from "../draft/Countdown.svelte";
  import RoundTrack from "../draft/RoundTrack.svelte";
  import { colorMarkStyle } from "#lib/players/colors.ts";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import SampleStatus from "../samples/SampleStatus.svelte";
  import DisplayPlayers from "./DisplayPlayers.svelte";

  /**
   * The draft on a shared display, as nobody in particular sees it, laid out for a screen across
   * the room: the artist up for auction, and the countdown across the top with every
   * bid beside them, and every player's lineup underneath. It plays each artist while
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
  // As many of the lot's bids as fit beside the artist, so a new one never pushes the lineups down.
  const bidsShown = $derived(dense ? 3 : 4);
  const lot = $derived(view.lot);
  const artist = $derived(lot ? artists[lot.artistId] : undefined);
  // A long name in smaller type, so it wraps to no more lines than leave the lineups on the screen.
  const longName = $derived((artist?.name.length ?? 0) > 18);
  const name = (id: string) => view.players[id]?.name ?? "Someone";
  const color = (id: string) => colors[id] ?? null;

  playEachLot(
    samplePlayer,
    () => (view.phase === "complete" ? undefined : lot?.artistId),
    () => sound,
  );
</script>

<div class="flex flex-1 flex-col gap-4">
  <!-- The bids beside the artist on a landscape screen, under it on a portrait one. -->
  <div class="grid grid-cols-[3fr_1fr] gap-4 portrait:grid-cols-1">
    <div
      class={[
        "flex min-w-0 flex-col rounded-xl border bg-card",
        dense ? "gap-3 px-6 py-4" : "gap-5 p-6",
      ]}
    >
      <RoundTrack {view} {artists} {colors} startOpen />

      {#if view.phase === "complete"}
        <div class="flex flex-1 flex-col justify-center py-6">
          <h2 class="text-7xl font-black tracking-tight">The draft is over</h2>
          <p class="mt-3 text-3xl text-muted-foreground">
            Next, name your festivals on your phones.
          </p>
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
          <!-- The artist alone: the bids have a card of their own, so a new one never moves the name. -->
          <div class="flex min-w-0 flex-1 flex-col justify-center gap-2">
            <h2
              class={[
                "leading-none font-black tracking-tight [overflow-wrap:anywhere] portrait:text-5xl",
                dense ? "text-6xl" : longName ? "text-7xl" : "text-8xl",
              ]}
            >
              {artist?.name ?? "Unknown artist"}<span class="sr-only">, {tierLabel(lot.tier)}</span>
            </h2>
            <!-- No play button: the sound toggle at the top plays or stops every artist. A sample that fails can be tried again. -->
            <div class="flex min-h-8 items-center gap-3">
              <SampleStatus artistId={lot.artistId} class="truncate text-base" retry={sound} />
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
          class="flex flex-col portrait:h-14 portrait:flex-row portrait:items-center portrait:gap-8 portrait:[&>li:nth-child(n+4)]:hidden"
        >
          {#each bids.slice(0, bidsShown) as bid, i (`${bid.playerId}-${bid.amount}`)}
            {@const leads = i === 0}
            {@const bidColor = color(bid.playerId)}
            <!-- The high bid in its player's color, its amount on a line of its own, to read from across the room. -->
            <li
              class={leads
                ? "mb-1 flex flex-col gap-1 rounded-lg bg-primary/15 px-3 py-2 font-bold motion-safe:animate-in motion-safe:duration-300 motion-safe:zoom-in-95 portrait:mb-0 portrait:h-full portrait:flex-row portrait:items-center portrait:gap-4"
                : "flex items-center gap-3 border-b py-2.5 text-xl last:border-b-0 portrait:border-b-0 text-muted-foreground"}
              style={leads && bidColor ? colorMarkStyle(bidColor) : undefined}
            >
              <span class={["flex min-w-0 flex-1 items-center gap-3", leads && "text-2xl"]}>
                <PlayerSwatch color={bidColor} class="size-4" />
                <span class="min-w-0 truncate">{name(bid.playerId)}</span>
              </span>
              <span
                class={[
                  "font-mono tabular-nums",
                  leads && "self-end text-5xl leading-none font-black portrait:self-center",
                ]}>{money(bid.amount)}</span
              >
            </li>
          {/each}
        </ol>
      {:else}
        <p class="text-xl text-muted-foreground portrait:flex portrait:h-14 portrait:items-center">
          {!lot
            ? "Bids on the next artist show here."
            : lot.phase === "bidding"
              ? `No bids yet. Bidding starts at ${money(minBid(lot))}.`
              : `Waiting for ${name(lot.openerId)} to open.`}
        </p>
      {/if}
    </section>
  </div>

  <DisplayPlayers {view} {artists} {colors} {dense} />
</div>
