<script lang="ts">
  import type { ResultsResponse } from "@draft/api";
  import { isIndexable, resultsDescription, resultsTitle } from "#lib/results/meta.ts";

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
  const title = $derived(customTitle ?? resultsTitle(code));
</script>

<svelte:head>
  <title>{title}</title>
  <meta property="og:title" content={title} />
  {#if results}
    <meta property="og:description" content={resultsDescription(results)} />
    <meta name="description" content={resultsDescription(results)} />
  {/if}
  {#if !isIndexable(results)}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>
