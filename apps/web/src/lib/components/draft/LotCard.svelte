<script lang="ts">
  import type { DraftArtist, DraftView, LotView } from "@draft/api";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { Badge } from "../ui/badge/index.ts";
  import * as Card from "../ui/card/index.ts";

  let {
    lot,
    artist,
    players,
    you,
    alone = false,
  }: {
    lot: LotView;
    /** From the snapshot's artists. */
    artist: DraftArtist | undefined;
    players: DraftView["players"];
    you: string;
    /** Nobody besides the opener could bid. */
    alone?: boolean;
  } = $props();

  const name = (id: string) => (id === you ? "You" : (players[id]?.name ?? "Someone"));
</script>

<section aria-label="Up for auction">
  <Card.Root>
    <Card.Content class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <Badge variant="secondary">{tierLabel(lot.tier)}</Badge>
        <span class="text-sm text-muted-foreground">
          {lot.openerId === you ? "You open" : `${name(lot.openerId)} opens`}
        </span>
      </div>
      <h2 class="text-3xl leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
        {artist?.name ?? "Unknown artist"}
      </h2>
      {#if lot.highBid}
        <p class="flex items-baseline gap-2">
          <span class="text-sm text-muted-foreground">High bid</span>
          <span class="font-mono text-2xl font-bold tabular-nums">${lot.highBid.amount}</span>
          <span class="font-medium [overflow-wrap:anywhere]">{name(lot.highBid.playerId)}</span>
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
    </Card.Content>
  </Card.Root>
</section>
