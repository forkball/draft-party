<script lang="ts">
  import { apiClient, rooms } from "#lib/api/endpoints.ts";
  import ResultsMeta from "#lib/components/results/ResultsMeta.svelte";
  import ResultsView from "#lib/components/results/ResultsView.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<ResultsMeta code={data.code} results={data.results} />

{#key data.code}
  <ResultsView
    code={data.code}
    access={data.access}
    results={data.results}
    load={() => rooms(apiClient()).results(data.code)}
  />
{/key}
