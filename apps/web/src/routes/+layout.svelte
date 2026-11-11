<script lang="ts">
  import favicon from "#lib/assets/favicon.svg";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<SiteHeader />

<main>
  {@render children()}
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    line-height: 1.5;
  }

  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 2rem 1.5rem;
  }
</style>
