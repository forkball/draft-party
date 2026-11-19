<script lang="ts">
  import { page } from "$app/state";
  import SuggestionPage from "#lib/components/artists/SuggestionPage.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  // From an artist, it's most likely about their tier. Without one, about someone missing.
  const artistId = $derived(page.params.artist ?? "");
</script>

<SuggestionPage artists={data.artists} kind={artistId ? "tier" : "add"} {artistId} />
