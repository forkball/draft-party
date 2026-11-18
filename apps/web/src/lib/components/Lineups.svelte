<script lang="ts">
  import type { PlayerResults } from "@draft/api";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import * as Card from "./ui/card/index.ts";

  let { players }: { players: PlayerResults[] } = $props();
</script>

<ul class="flex flex-col gap-4">
  {#each players as player (player.playerId)}
    <li>
      <Card.Root>
        <Card.Header>
          <Card.Title><h2 class="[overflow-wrap:anywhere]">{player.displayName}</h2></Card.Title>
          <Card.Description>
            Spent ${player.spent} · ${player.remaining} left
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <ol class="flex flex-col divide-y" aria-label="{player.displayName}'s lineup">
            {#each player.lineup as entry (entry.artistId)}
              <li class="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
                <span class="w-24 shrink-0 text-xs text-muted-foreground">
                  {tierLabel(entry.tier)}
                </span>
                <span class="flex-1 font-medium [overflow-wrap:anywhere]">{entry.name}</span>
                <span class="font-mono text-sm tabular-nums">${entry.price}</span>
              </li>
            {:else}
              <li class="text-sm text-muted-foreground italic">No artists</li>
            {/each}
          </ol>
        </Card.Content>
      </Card.Root>
    </li>
  {/each}
</ul>
