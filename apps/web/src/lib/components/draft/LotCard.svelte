<script lang="ts">
  import type { DraftArtist, DraftView, LotView } from "@draft/api";
  import type { Snippet } from "svelte";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { Badge } from "../ui/badge/index.ts";
  import * as Card from "../ui/card/index.ts";

  let {
    lot,
    artist,
    players,
    you,
    alone = false,
    children,
  }: {
    lot: LotView;
    /** From the snapshot's artists. */
    artist: DraftArtist | undefined;
    players: DraftView["players"];
    you: string;
    /** Nobody besides the opener could bid. */
    alone?: boolean;
    /** Shown under the lot's details: the players. */
    children?: Snippet;
  } = $props();

  const name = (id: string) => (id === you ? "You" : (players[id]?.name ?? "Someone"));
</script>

<section aria-label="Up for auction">
  <Card.Root>
    <Card.Content class="flex flex-col gap-3">
      <div>
        <Badge variant="secondary">{tierLabel(lot.tier)}</Badge>
      </div>
      <h2 class="text-3xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
        {artist?.name ?? "Unknown artist"}
      </h2>
      {#if lot.highBid}
        <!-- Just the amount: the crown on the player cards shows who holds it. -->
        <p>
          <span class="sr-only">High bid</span>
          <span class="font-mono text-4xl font-bold tabular-nums">${lot.highBid.amount}</span>
          <span class="sr-only">, {name(lot.highBid.playerId)}</span>
        </p>
      {:else}
        <p class="text-muted-foreground">
          {lot.openerId === you && alone
            ? "Nobody else can bid, so they're yours to claim."
            : lot.openerId === you
              ? "Make the opening offer to start the bidding."
              : `Waiting for ${name(lot.openerId)}'s opening offer.`}
        </p>
      {/if}
      {#if lot.skipped.length > 0}
        <p class="text-sm text-muted-foreground">
          Skipped by {lot.skipped.map((id) => (id === you ? "you" : name(id))).join(", ")}
        </p>
      {/if}
      {@render children?.()}
    </Card.Content>
  </Card.Root>
</section>
