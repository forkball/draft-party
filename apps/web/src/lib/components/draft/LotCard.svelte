<script lang="ts">
  import { tierLabel } from "@draft/festival";
  import type { DraftArtist, DraftView, LotView } from "@draft/api";
  import { listOf } from "#lib/format.ts";
  import type { Snippet } from "svelte";
  import SampleButton from "../samples/SampleButton.svelte";
  import SampleStatus from "../samples/SampleStatus.svelte";
  import * as Card from "../ui/card/index.ts";

  let {
    lot,
    artist,
    players,
    you,
    claim = null,
    children,
  }: {
    lot: LotView;
    /** From the snapshot's artists. */
    artist: DraftArtist | undefined;
    players: DraftView["players"];
    you: string;
    /** Why the opener can only claim the artist, as `claimOnly` says. */
    claim?: "skipped" | "alone" | null;
    /** Shown under the lot's details: the players. */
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
        <div class="flex min-w-0 flex-col items-start">
          <h2
            class="text-3xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere] short:text-2xl"
          >
            {artistName}
          </h2>
          <p class="text-sm text-muted-foreground">{tierLabel(lot.tier)}</p>
        </div>
        {#if lot.highBid}
          <!-- Labelled, so it doesn't read as a budget beside the player cards' amounts;
               the crown on the player cards shows who holds it. -->
          <p class="flex shrink-0 flex-col items-end">
            <!-- Keyed by the amount, so it pops with every new bid. -->
            {#key lot.highBid.amount}
              <span
                class="inline-flex items-start text-7xl leading-none font-black tracking-tighter text-primary tabular-nums motion-safe:animate-in motion-safe:duration-300 motion-safe:zoom-in-110 short:text-6xl"
                ><span class="mt-2 mr-0.5 text-4xl font-extrabold short:mt-1.5 short:text-3xl"
                  >$</span
                >{lot.highBid.amount}</span
              >
            {/key}
            <span class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
              >High bid</span
            ><span class="sr-only">, {name(lot.highBid.playerId)}</span>
          </p>
        {/if}
      </div>
      <!-- Across the card rather than under the name, so the high bid doesn't squeeze what's
           playing under the button. -->
      <div class="flex items-center gap-2">
        <SampleButton artistId={lot.artistId} name={artistName} labelled />
        <SampleStatus artistId={lot.artistId} class="min-w-0" />
      </div>
      {#if !lot.highBid}
        <p class="text-muted-foreground">
          {lot.openerId === you && claim === "skipped"
            ? "Everyone else skipped, so they're yours to claim."
            : lot.openerId === you && claim === "alone"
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
