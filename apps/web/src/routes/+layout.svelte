<script lang="ts">
  import "../app.css";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { asset, resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import favicon from "#lib/assets/favicon.svg";
  import SiteHeader from "#lib/components/site/SiteHeader.svelte";
  import { headerState } from "#lib/session/header.svelte.ts";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();

  // In the browser only: the account belongs to this browser's token.
  onMount(() => void accountState.load());
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <link rel="apple-touch-icon" href={asset("apple-touch-icon.png")} />
</svelte:head>

<!-- The home page is the title itself, so it doesn't need the header. -->
{#if page.route.id !== "/"}
  <SiteHeader
    account={accountState.account}
    accountLoaded={accountState.loaded}
    nav={!headerState.hideNav}
    signOut={async () => {
      await accountState.signOut();
      await goto(resolve("/"));
    }}
  />
{/if}

<main class="mx-auto flex max-w-lg flex-col gap-4 px-4 pt-4 pb-12 short:gap-3 short:pt-3">
  {@render children()}
</main>
