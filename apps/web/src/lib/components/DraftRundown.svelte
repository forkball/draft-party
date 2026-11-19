<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { LINEUP_SIZE } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import * as Card from "./ui/card/index.ts";

  // The room's own numbers, so the rundown matches the draft about to start, even as the owner edits them.
  let { settings }: { settings: RoomSettings } = $props();

  const steps = $derived([
    `Each round, one artist goes up for auction. ${tierLabel(1)}s come first, and once everyone has an artist, it moves down to ${tierLabel(2).toLowerCase()}s, and so on.`,
    `Players take turns opening, in a random order. The opener names a starting price, from $0 up to their whole budget, within ${settings.openTimeoutSec} seconds.`,
    `Then anyone can bid, at least $1 over the high bid. Every bid restarts the ${settings.bidTimeoutSec}-second countdown, and whoever holds the high bid when it runs out wins the artist.`,
    "Pass to sit out the current bid, or fold to sit out the rest of the artist. When nobody else can bid, the high bidder wins right away.",
    "Nothing is held back for empty slots, so spend carefully: with $0 left, you can only win an artist you open at $0 and nobody outbids.",
    "When every lineup is full, each one becomes a festival poster and the votes decide who drafted best. Money left over breaks ties.",
  ]);
</script>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>How the draft works</h2></Card.Title>
    <Card.Description>
      Everyone gets ${settings.budget} to build a festival lineup of {LINEUP_SIZE} artists, one live auction
      at a time.
    </Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-col gap-3 text-sm">
    <ol class="flex list-decimal flex-col gap-2 pl-5 marker:text-muted-foreground">
      {#each steps as step (step)}
        <li>{step}</li>
      {/each}
    </ol>
    <p class="text-muted-foreground">
      If you drop out, the draft keeps going. Come back to this page to pick up where you left off.
    </p>
  </Card.Content>
</Card.Root>
