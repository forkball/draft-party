<script lang="ts">
  import type { PlayerResults } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import * as Card from "../ui/card/index.ts";
  import LineupArtists from "./LineupArtists.svelte";
  import LineupTitle from "./LineupTitle.svelte";

  let { players }: { players: PlayerResults[] } = $props();

  // The player outlives the page, so a sample stops when the lineups go.
  $effect(() => () => samplePlayer.stop());
</script>

<ul class="flex flex-col gap-4">
  {#each players as player (player.playerId)}
    <li>
      <Card.Root>
        <Card.Header>
          <Card.Title>
            <h2>
              <LineupTitle
                displayName={player.displayName}
                lineupName={player.lineupName}
                color={player.color}
              />
            </h2>
          </Card.Title>
          <Card.Description>
            Spent {money(player.spent)} · {money(player.remaining)} left
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <LineupArtists lineup={player.lineup} label="{player.displayName}'s lineup" />
        </Card.Content>
      </Card.Root>
    </li>
  {/each}
</ul>
