<script lang="ts">
  import { resolve } from "$app/paths";
  import ArtistList from "#lib/components/artists/ArtistList.svelte";
  import type { PageProps } from "./$types";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Festival artists · Draft Party</title>
</svelte:head>

<header class="flex flex-col gap-2">
  <PageHeading>Festival artists</PageHeading>
  <p class="text-muted-foreground">
    The artists a festival draft can put up for auction, in the tier each would land in.
  </p>
  <p class="text-sm text-muted-foreground">
    Someone in the wrong tier, or missing? Use “Suggest a change” next to them, or
    <a href={resolve("/festival/artists/suggest/[[artist]]", {})}>suggest a new artist</a>.
  </p>
</header>

<ArtistList artists={data.artists} />
