<script lang="ts">
  import type { DraftArtists, DraftView, PlayerColor } from "@draft/api";
  import { money } from "#lib/format.ts";
  import type { DisplayBid } from "#lib/display/display.svelte.ts";
  import { playEachLot, samplePlayer } from "#lib/samples/player.svelte.ts";
  import Countdown from "../draft/Countdown.svelte";
  import LotCard from "../draft/LotCard.svelte";
  import PlayerStrip from "../draft/PlayerStrip.svelte";
  import RoundTrack from "../draft/RoundTrack.svelte";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import * as Card from "../ui/card/index.ts";

  /** How many of the lot's bids the board lists. */
  const BIDS_SHOWN = 6;

  /**
   * The draft on a shared display, as nobody in particular sees it: the artist up for auction,
   * who has bid, the countdown, the round and every player. It plays each artist while `sound`
   * is on, and phones in a room with a display play nothing.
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

  const lot = $derived(view.lot);
  const name = (id: string) => view.players[id]?.name ?? "Someone";

  playEachLot(
    samplePlayer,
    () => (view.phase === "complete" ? undefined : lot?.artistId),
    () => sound,
  );
</script>

<div class="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
  <div class="flex flex-col gap-4">
    {#if view.phase === "complete"}
      <Card.Root>
        <Card.Content class="py-6 text-center">
          <h2 class="text-4xl font-bold">The draft is over</h2>
          <p class="mt-2 text-xl text-muted-foreground">Voting is next, on your phones.</p>
        </Card.Content>
      </Card.Root>
    {:else if !lot}
      <Card.Root role="region" aria-label="Between artists">
        <Card.Content class="flex flex-col gap-3">
          <p class="text-2xl font-medium">{announcement ?? "The next artist is coming up."}</p>
          {#if view.nextLotAt !== null}
            <Countdown
              deadline={view.nextLotAt}
              {serverOffset}
              durationMs={view.settings.lotBreakMs}
              label="Next artist in"
            />
          {/if}
        </Card.Content>
      </Card.Root>
    {:else}
      <LotCard {lot} artist={artists[lot.artistId]} players={view.players} you="" />
      <Card.Root size="sm" class="py-3">
        <Card.Content class="px-3">
          <Countdown
            deadline={lot.deadline}
            {serverOffset}
            durationMs={lot.phase === "opening"
              ? view.settings.openTimeoutMs
              : view.settings.bidTimeoutMs}
            label={lot.phase === "opening" ? "Opening offer due in" : "Bidding ends in"}
          />
        </Card.Content>
      </Card.Root>
      {#if bids.length > 0}
        <section aria-label="Bids" class="rounded-xl border bg-card px-4 py-3">
          <ol class="flex flex-col divide-y">
            {#each bids.slice(0, BIDS_SHOWN) as bid, i (`${bid.playerId}-${bid.amount}`)}
              <li
                class={[
                  "flex items-center gap-3 py-2 text-xl",
                  i === 0 ? "font-bold" : "text-muted-foreground",
                ]}
              >
                <PlayerSwatch color={colors[bid.playerId] ?? null} class="size-4" />
                <span class="min-w-0 flex-1 truncate">{name(bid.playerId)}</span>
                <span class="tabular-nums">{money(bid.amount)}</span>
              </li>
            {/each}
          </ol>
        </section>
      {/if}
    {/if}
  </div>

  <Card.Root>
    <Card.Content class="flex flex-col gap-3">
      <RoundTrack {view} {artists} {colors} />
      <div class="border-t pt-3">
        <PlayerStrip {view} you="" {colors} />
      </div>
    </Card.Content>
  </Card.Root>
</div>
