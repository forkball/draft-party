<script lang="ts">
  import type { ResultsResponse } from "@draft/api";
  import { isIndexable, resultsDescription, resultsTitle } from "#lib/results/meta.ts";
  import PageMeta from "../site/PageMeta.svelte";

  let {
    code,
    results,
    title: customTitle,
  }: {
    code: string;
    /** What the server loaded: `null` in players-only rooms. */
    results: ResultsResponse | null;
    /** Defaults to the results page's title. */
    title?: string;
  } = $props();
</script>

<!-- A players-only room's lineups are private: its preview gets the site's description. -->
<PageMeta
  title={customTitle ?? resultsTitle(code)}
  description={results ? resultsDescription(results) : undefined}
  noindex={!isIndexable(results)}
/>
