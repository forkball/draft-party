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
