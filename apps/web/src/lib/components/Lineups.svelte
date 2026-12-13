<script lang="ts">
  import type { PlayerResults } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import ExternalLink from "./ExternalLink.svelte";
  import PlayerSwatch from "./PlayerSwatch.svelte";
  import SampleButton from "./SampleButton.svelte";
  import SampleStatus from "./SampleStatus.svelte";
  import * as Card from "./ui/card/index.ts";

  let { players }: { players: PlayerResults[] } = $props();

  // The player outlives the page, so a sample stops when the lineups go.
  $effect(() => () => samplePlayer.stop());

  // The catalog has no Spotify IDs, so the link searches by name. For most acts the artist is
  // the top result.
  const spotifySearch = (name: string) =>
    `https://open.spotify.com/search/${encodeURIComponent(name)}`;
</script>

<ul class="flex flex-col gap-4">
  {#each players as player (player.playerId)}
    <li>
      <Card.Root>
        <Card.Header>
          <Card.Title>
            <h2 class="flex items-center gap-2 [overflow-wrap:anywhere]">
              <PlayerSwatch color={player.color} />{player.displayName}
            </h2>
          </Card.Title>
          <Card.Description>
            Spent {money(player.spent)} · {money(player.remaining)} left
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <ol class="flex flex-col divide-y" aria-label="{player.displayName}'s lineup">
            {#each player.lineup as entry (entry.artistId)}
              <li class="flex flex-wrap items-center gap-x-3 py-2 first:pt-0 last:pb-0">
                <SampleButton artistId={entry.artistId} name={entry.name} />
                <!-- The role under the name rather than in a column of its own, so a long name
                     gets the row's width instead of wrapping a few letters at a time. -->
                <span class="flex min-w-0 flex-1 flex-col">
                  <ExternalLink
                    href={spotifySearch(entry.name)}
                    label="on Spotify (opens in a new tab)"
                    class="font-medium underline-offset-4 [overflow-wrap:anywhere] hover:underline"
                    >{entry.name}</ExternalLink
                  >
                  <span class="text-xs text-muted-foreground">{tierLabel(entry.tier)}</span>
                </span>
                <span class="font-mono text-sm tabular-nums">{money(entry.price)}</span>
                <!-- Under the name, past the button (2rem) and the gap. -->
                <SampleStatus artistId={entry.artistId} class="basis-full pl-11" />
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
