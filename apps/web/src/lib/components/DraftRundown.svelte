<script lang="ts">
  import type { RoomSettings } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { LINEUP_SIZE } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import * as Card from "./ui/card/index.ts";

  // The room's own numbers, so the rundown matches the draft about to start.
  let { settings }: { settings: RoomSettings } = $props();

  const steps = $derived([
    `Artists go up for auction one at a time, ${tierLabel(1).toLowerCase()}s first.`,
    `Players take turns opening, with ${settings.openTimeoutSec}s to name a starting price.`,
    `Each bid resets the ${settings.bidTimeoutSec}s countdown. The highest bid wins.`,
    "Then everyone votes on the lineups. Leftover money breaks ties.",
  ]);

  // Side rules, kept apart so the steps above stay a simple walkthrough.
  const extras = [
    "Every artist plays at their peak, so legends who've died or split up are fair game.",
  ];
</script>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>How the draft works</h2></Card.Title>
    <Card.Description>
      Build a {LINEUP_SIZE}-artist festival lineup with {money(settings.budget)}.
    </Card.Description>
  </Card.Header>
  <Card.Content class="text-sm">
    <ol class="flex list-decimal flex-col gap-1 pl-5 marker:text-muted-foreground">
      {#each steps as step (step)}
        <li>{step}</li>
      {/each}
    </ol>
    <ul class="mt-3 flex flex-col gap-1 border-t pt-3 text-muted-foreground">
      {#each extras as extra (extra)}
        <li>{extra}</li>
      {/each}
    </ul>
  </Card.Content>
</Card.Root>
