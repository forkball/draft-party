<script lang="ts">
  import type { ResultsResponse } from "@draft/api";
  import {
    isIndexable,
    RESULTS_CARD_TITLE,
    resultsDescription,
    resultsTitle,
  } from "#lib/results/meta.ts";
  import PageMeta from "../site/PageMeta.svelte";

  let {
    code,
    results,
    title: customTitle,
    cardTitle = RESULTS_CARD_TITLE,
  }: {
    code: string;
    /** What the server loaded: `null` in players-only rooms. */
    results: ResultsResponse | null;
    /** Defaults to the results page's title. */
    title?: string;
    /** The title in link previews. Defaults to the results page's. */
    cardTitle?: string;
  } = $props();
</script>

<!-- A players-only room's lineups are private: its preview gets the site's description. -->
<PageMeta
  title={customTitle ?? resultsTitle(code)}
  {cardTitle}
  description={results ? resultsDescription(results) : undefined}
  noindex={!isIndexable(results)}
/>
