<script lang="ts">
  import { resolve } from "$app/paths";
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import { account as accountApi } from "#lib/api.ts";
  import { accountState } from "#lib/account.svelte.ts";
  import DraftHistory from "#lib/components/account/DraftHistory.svelte";
  import GuestPrompt from "#lib/components/account/GuestPrompt.svelte";
</script>

<svelte:head>
  <title>Account · Draft Party</title>
</svelte:head>

{#if !accountState.loaded}
  <h1 class="text-2xl font-bold tracking-tight">Account</h1>
  <p class="text-muted-foreground">Loading…</p>
{:else if accountState.account}
  <div class="flex items-center justify-between gap-3">
    <h1 class="min-w-0 text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">
      {accountState.account.username}
    </h1>
    <a href={resolve("/account/settings")} class="shrink-0 text-sm">
      <SettingsIcon class="mr-1 inline size-4 align-[-3px]" aria-hidden="true" />Settings
    </a>
  </div>
  <DraftHistory load={() => accountApi().history()} />
{:else}
  <h1 class="text-2xl font-bold tracking-tight">Account</h1>
  <GuestPrompt />
{/if}
