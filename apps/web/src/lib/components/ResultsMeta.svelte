<script lang="ts">
  import type { ResultsResponse } from "@draft/api";
  import { isIndexable, resultsDescription, resultsTitle } from "#lib/results.ts";

  /** `results` is what the server loaded: `null` in players-only rooms. */
  let { code, results }: { code: string; results: ResultsResponse | null } = $props();
  const title = $derived(resultsTitle(code));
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
