<script lang="ts">
  import { resolve } from "$app/paths";
  import ArtistList from "#lib/components/artists/ArtistList.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Artists · Draft Party</title>
</svelte:head>

<header class="flex flex-col gap-2">
  <h1 class="text-2xl font-bold tracking-tight">Artists</h1>
  <p class="text-muted-foreground">
    Every artist a draft can put up for auction, in the tier they'd land in. Think someone's in the
    wrong tier, or missing? Tell us.
  </p>
  <a
    href={resolve("/artists/suggest/[[artist]]", {})}
    class={buttonVariants({ variant: "outline", class: "self-start" })}
  >
    Suggest an artist
  </a>
</header>

<ArtistList artists={data.artists} />
