<script lang="ts">
  import type { AccountView } from "@draft/api";
  import { resolve } from "$app/paths";
  import AccountLink from "./account/AccountLink.svelte";

  let {
    title = "Draft Party",
    account = null,
    accountLoaded = false,
    nav = true,
  }: {
    title?: string;
    account?: AccountView | null;
    accountLoaded?: boolean;
    /** Whether to show the links. Off during a draft. */
    nav?: boolean;
  } = $props();
</script>

<header class="mx-auto flex max-w-lg items-baseline justify-between gap-4 px-4 pt-4">
  <a href={resolve("/")} class="font-bold hover:no-underline">{title}</a>
  {#if nav}
    <nav aria-label="Site" class="flex items-baseline gap-4">
      {#if account?.isAdmin}
        <a href={resolve("/admin/submissions")} class="text-sm">Review</a>
      {/if}
      <a href={resolve("/submissions")} class="text-sm">Feedback</a>
      <AccountLink {account} loaded={accountLoaded} />
    </nav>
  {/if}
</header>
