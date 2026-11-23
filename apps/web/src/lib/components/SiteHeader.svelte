<script lang="ts">
  import type { AccountView } from "@draft/api";
  import { resolve } from "$app/paths";
  import SiteMenu from "./SiteMenu.svelte";

  let {
    title = "Draft Party",
    account = null,
    accountLoaded = false,
    nav = true,
    signOut = async () => {},
  }: {
    title?: string;
    account?: AccountView | null;
    accountLoaded?: boolean;
    /** Whether to show the menu. Off during a draft. */
    nav?: boolean;
    signOut?: () => Promise<void>;
  } = $props();
</script>

<header class="mx-auto flex max-w-lg items-center justify-between gap-4 px-4 pt-4">
  <a href={resolve("/")} class="font-bold hover:no-underline">{title}</a>
  {#if nav}
    <nav aria-label="Site" class="-mr-2">
      <SiteMenu {account} loaded={accountLoaded} {signOut} />
    </nav>
  {/if}
</header>
