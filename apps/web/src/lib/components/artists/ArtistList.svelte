<script lang="ts">
  import { tierLabel } from "@draft/festival";
  import type { CatalogArtist } from "@draft/api";
  import { resolve } from "$app/paths";
  import { groupByTier, nameMatches } from "#lib/artists/search.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";

  let {
    artists,
  }: {
    /** The catalog, headliners first. */
    artists: CatalogArtist[];
  } = $props();

  const uid = $props.id();
  let filter = $state("");

  const tiers = $derived.by(() => {
    const shown = artists.filter((a) => nameMatches(a.name, filter));
    return groupByTier(shown);
  });
</script>

<Field id="{uid}-filter" label="Find an artist">
  <Input id="{uid}-filter" class="h-10" type="search" bind:value={filter} autocomplete="off" />
</Field>

{#each tiers as group (group.tier)}
  <Card.Root>
    <Card.Header>
      <Card.Title><h2>{group.tier}. {tierLabel(group.tier)}</h2></Card.Title>
    </Card.Header>
    <Card.Content>
      <ul class="flex flex-col divide-y" aria-label={tierLabel(group.tier)}>
        {#each group.artists as artist (artist.id)}
          <li class="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <span class="font-medium [overflow-wrap:anywhere]">{artist.name}</span>
            <a
              href={resolve("/festival/artists/suggest/[[artist]]", { artist: artist.id })}
              class="shrink-0 text-xs text-muted-foreground"
              aria-label="Suggest a change to {artist.name}"
            >
              Suggest a change
            </a>
          </li>
        {/each}
      </ul>
    </Card.Content>
  </Card.Root>
{:else}
  <p class="text-muted-foreground">
    No artist matches “{filter.trim()}”.
    <a href={resolve("/festival/artists/suggest/[[artist]]", {})}>Suggest adding them</a>
  </p>
{/each}
