<script lang="ts">
  import { resolve } from "$app/paths";
  import ArtistList from "#lib/components/artists/ArtistList.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Festival artists · Draft Party</title>
</svelte:head>

<header class="flex flex-col gap-2">
  <h1 class="text-2xl font-bold tracking-tight">Festival artists</h1>
  <p class="text-muted-foreground">
    The artists a festival draft can put up for auction, in the tier each would land in.
  </p>
  <p class="text-sm text-muted-foreground">
    Someone in the wrong tier, or missing? Use “Suggest a change” next to them, or
    <a href={resolve("/festival/artists/suggest/[[artist]]", {})}>suggest a new artist</a>.
  </p>
</header>

<ArtistList artists={data.artists} />
