<script lang="ts">
  import { resolve } from "$app/paths";
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import { account as accountApi } from "#lib/api.ts";
  import { accountState } from "#lib/account.svelte.ts";
  import DraftHistory from "#lib/components/account/DraftHistory.svelte";
  import GuestPrompt from "#lib/components/account/GuestPrompt.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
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
    <a
      href={resolve("/account/settings")}
      class={buttonVariants({ variant: "ghost", size: "icon" })}
      aria-label="Settings"
      title="Settings"
    >
      <SettingsIcon class="size-5" aria-hidden="true" />
    </a>
  </div>
  <DraftHistory load={() => accountApi().history()} />
{:else}
  <h1 class="text-2xl font-bold tracking-tight">Account</h1>
  <GuestPrompt />
{/if}
