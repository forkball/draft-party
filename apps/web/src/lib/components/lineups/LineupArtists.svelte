<script lang="ts">
  import { spotifySearchUrl } from "@draft/festival";
  import type { ResultsEntry } from "@draft/api";
  import ExternalLink from "../ui/ExternalLink.svelte";
  import SampleButton from "../samples/SampleButton.svelte";
  import SampleStatus from "../samples/SampleStatus.svelte";
  import LineupEntry from "./LineupEntry.svelte";

  /** One lineup's artists, as billed, each with a sample to play and a link to Spotify. */
  let { lineup, label }: { lineup: ResultsEntry[]; label: string } = $props();

  // The catalog has no Spotify IDs, so the link searches by name. For most acts the artist is
  // the top result.
</script>

<ol class="flex flex-col divide-y" aria-label={label}>
  {#each lineup as entry (entry.artistId)}
    <li class="flex flex-wrap items-center gap-x-3 py-2 first:pt-0 last:pb-0">
      <SampleButton artistId={entry.artistId} name={entry.name} />
      <LineupEntry tier={entry.tier} price={entry.price}>
        <ExternalLink
          href={spotifySearchUrl(entry.name)}
          label="on Spotify (opens in a new tab)"
          class="font-medium underline-offset-4 [overflow-wrap:anywhere] hover:underline"
          >{entry.name}</ExternalLink
        >
      </LineupEntry>
      <!-- Under the name, past the button (2rem) and the gap. -->
      <SampleStatus artistId={entry.artistId} class="basis-full pl-11" />
    </li>
  {:else}
    <li class="text-sm text-muted-foreground italic">No artists</li>
  {/each}
</ol>
