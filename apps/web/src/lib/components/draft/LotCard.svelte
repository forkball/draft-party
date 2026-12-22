<script lang="ts">
  import { tierLabel } from "@draft/festival";
  import type { DraftArtist, DraftView, LotView } from "@draft/api";
  import { listOf, money } from "#lib/format.ts";
  import { minBid } from "@draft/game";
  import type { Snippet } from "svelte";
  import SampleButton from "../samples/SampleButton.svelte";
  import SampleStatus from "../samples/SampleStatus.svelte";
  import * as Card from "../ui/card/index.ts";

  let {
    lot,
    artist,
    players,
    you,
    claim = false,
    sound = true,
    children,
  }: {
    lot: LotView;
    /** From the snapshot's artists. */
    artist: DraftArtist | undefined;
    players: DraftView["players"];
    you: string;
    /** Whether the opener can only claim the artist, as `claimOnly` says. */
    claim?: boolean;
    /** Whether to offer the artist's sample: not on a phone when a shared display plays it. */
    sound?: boolean;
    /** Shown under the lot's details: the round and the players. */
    children?: Snippet;
  } = $props();

  const artistName = $derived(artist?.name ?? "Unknown artist");
  const name = (id: string) => (id === you ? "You" : (players[id]?.name ?? "Someone"));
</script>

<section aria-label="Up for auction">
  <Card.Root size="sm">
    <Card.Content class="flex flex-col gap-3 short:gap-2">
      <!-- The high bid sits to the right of the artist rather than on its own
           line, so short screens keep room for the bid controls. -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 flex-col items-start gap-1">
          <h2 class="text-2xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
            {artistName}<span class="sr-only">, {tierLabel(lot.tier)}</span>
          </h2>
          {#if sound}
            <SampleButton artistId={lot.artistId} name={artistName} round />
          {/if}
        </div>
        {#if lot.highBid}
          <!-- Labelled, so it doesn't read as a budget beside the player cards' amounts;
               the crown on the player cards shows who holds it. -->
          <p class="flex shrink-0 flex-col items-end">
            <!-- Keyed by the amount, so it pops with every new bid. -->
            {#key lot.highBid.amount}
              <span
                class="inline-flex items-start text-5xl leading-none font-black tracking-tighter text-primary tabular-nums motion-safe:animate-in motion-safe:duration-300 motion-safe:zoom-in-110"
                ><span class="mt-1 mr-0.5 text-2xl font-extrabold">$</span>{lot.highBid
                  .amount}</span
              >
            {/key}
            <span class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
              >High bid</span
            ><span class="sr-only">, {name(lot.highBid.playerId)}</span>
          </p>
        {/if}
      </div>
      <!-- Across the card rather than under the button, so the high bid doesn't squeeze it. -->
      {#if sound}
        <SampleStatus artistId={lot.artistId} class="min-w-0" />
      {/if}
      {#if !lot.highBid}
        <p class="text-muted-foreground">
          {lot.phase === "bidding"
            ? `No bids yet. Bidding starts at ${money(minBid(lot))}.`
            : lot.openerId === you && claim
              ? "Nobody else can bid, so they're yours to claim."
              : lot.openerId === you
                ? "Make the opening offer to start the bidding."
                : `Waiting for ${name(lot.openerId)}'s opening offer.`}
        </p>
      {/if}
      {#if lot.skipped.length > 0}
        <p class="text-sm text-muted-foreground">
          Skipped by {listOf(lot.skipped.map((id) => (id === you ? "you" : name(id))))}
        </p>
      {/if}
      {@render children?.()}
    </Card.Content>
  </Card.Root>
</section>
