<script lang="ts">
  import SuggestionPage from "#lib/components/artists/SuggestionPage.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<!-- A static route, so it wins over [[artist]]: no artist's id is "genres". -->
<SuggestionPage artists={data.artists} kind="genres" />
