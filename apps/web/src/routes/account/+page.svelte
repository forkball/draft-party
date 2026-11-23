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
  {@const { username, displayName } = accountState.account}
  <div
    class="flex items-center gap-3 rounded-xl bg-card px-4 py-3 text-card-foreground shadow-xs ring-1 ring-foreground/10"
  >
    <span
      class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary uppercase"
      aria-hidden="true">{username[0]}</span
    >
    <div class="flex min-w-0 flex-1 flex-col">
      <h1 class="truncate text-xl font-bold tracking-tight">{username}</h1>
      {#if displayName}
        <p class="truncate text-sm text-muted-foreground">Plays as {displayName}</p>
      {/if}
    </div>
    <a
      href={resolve("/account/settings")}
      class={buttonVariants({
        variant: "outline",
        size: "sm",
        class: "shrink-0 text-foreground hover:no-underline",
      })}
    >
      <SettingsIcon aria-hidden="true" />Settings
    </a>
  </div>
  <DraftHistory load={() => accountApi().history()} />
{:else}
  <h1 class="text-2xl font-bold tracking-tight">Account</h1>
  <GuestPrompt />
{/if}
