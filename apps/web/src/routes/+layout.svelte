<script lang="ts">
  import "../app.css";
  import { page } from "$app/state";
  import favicon from "#lib/assets/favicon.svg";
  import SiteHeader from "#lib/components/SiteHeader.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
</svelte:head>

<!-- The home page is the title itself, so it doesn't need the header. -->
{#if page.route.id !== "/"}
  <SiteHeader />
{/if}

<main class="mx-auto flex max-w-lg flex-col gap-4 px-4 pt-4 pb-12">
  {@render children()}
</main>
