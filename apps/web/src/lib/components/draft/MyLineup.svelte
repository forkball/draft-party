<script lang="ts">
  import type { DraftArtists, DraftView } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { LINEUP_SIZE } from "@draft/game";
  import { flip } from "svelte/animate";
  import { fly } from "svelte/transition";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { lineupOf } from "#lib/draft/view.ts";
  import * as Card from "../ui/card/index.ts";

  let {
    view,
    artists,
    you,
  }: {
    view: DraftView;
    artists: DraftArtists;
    you: string;
  } = $props();

  // As it's billed: by tier, then by price paid.
  const lineup = $derived(lineupOf(view, you));
</script>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Your lineup ({lineup.length}/{LINEUP_SIZE})</h2></Card.Title>
  </Card.Header>
  <Card.Content>
    <ol class="flex flex-col divide-y" aria-label="Your lineup">
      {#each lineup as entry (entry.artistId)}
        <li
          class="flex items-center gap-3 py-2 first:pt-0"
          in:fly={{ y: -24, duration: 400 }}
          animate:flip={{ duration: 300 }}
        >
          <span class="w-24 shrink-0 text-xs text-muted-foreground">{tierLabel(entry.tier)}</span>
          <span class="flex-1 font-medium [overflow-wrap:anywhere]">
            {artists[entry.artistId]?.name ?? "Unknown artist"}
          </span>
          <span class="font-mono text-sm tabular-nums">{money(entry.price)}</span>
        </li>
      {/each}
      {#each { length: LINEUP_SIZE - lineup.length }, i (i)}
        <li class="py-2 text-sm text-muted-foreground italic last:pb-0">Open slot</li>
      {/each}
    </ol>
  </Card.Content>
</Card.Root>
