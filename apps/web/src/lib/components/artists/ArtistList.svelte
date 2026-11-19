<script lang="ts">
  import type { CatalogArtist } from "@draft/api";
  import { resolve } from "$app/paths";
  import { TIER_COUNT } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    artists,
  }: {
    /** The catalog, headliners first. */
    artists: CatalogArtist[];
  } = $props();

  const uid = $props.id();
  let filter = $state("");

  // Accents don't matter when searching: "bjork" finds Björk.
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  const tiers = $derived.by(() => {
    const query = fold(filter.trim());
    const shown = query ? artists.filter((a) => fold(a.name).includes(query)) : artists;
    return Array.from({ length: TIER_COUNT }, (_, i) => ({
      tier: i + 1,
      artists: shown.filter((a) => a.tier === i + 1),
    })).filter((group) => group.artists.length > 0);
  });
</script>

<div class="flex flex-col gap-1.5">
  <Label for="{uid}-filter">Find an artist</Label>
  <Input id="{uid}-filter" class="h-10" type="search" bind:value={filter} autocomplete="off" />
</div>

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
