<script lang="ts">
  import { resolve } from "$app/paths";
  import SettingsIcon from "@lucide/svelte/icons/settings";
  import { account as accountApi } from "#lib/api/endpoints.ts";
  import { accountState } from "#lib/session/account.svelte.ts";
  import DraftHistory from "#lib/components/account/DraftHistory.svelte";
  import GuestPrompt from "#lib/components/account/GuestPrompt.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";
  import Tile from "#lib/components/ui/Tile.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
</script>

<svelte:head>
  <title>Account · Draft Party</title>
</svelte:head>

{#if !accountState.loaded}
  <PageHeading>Account</PageHeading>
  <Loading spinner={false} />
{:else if accountState.account}
  {@const { username, displayName } = accountState.account}
  <Tile class="flex items-center gap-3">
    <span
      class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary uppercase"
      aria-hidden="true">{username[0]}</span
    >
    <div class="flex min-w-0 flex-1 flex-col">
      <PageHeading class="truncate text-xl">{username}</PageHeading>
      {#if displayName}
        <p class="truncate text-sm text-muted-foreground">Plays as {displayName}</p>
      {/if}
    </div>
    <a
      href={resolve("/account/settings")}
      class={buttonVariants({
        variant: "ghost",
        size: "icon",
        class: "-mr-2 shrink-0 text-muted-foreground hover:no-underline",
      })}
      aria-label="Settings"
      title="Settings"
    >
      <SettingsIcon class="size-5" aria-hidden="true" />
    </a>
  </Tile>
  <DraftHistory load={() => accountApi().history()} />
{:else}
  <PageHeading>Account</PageHeading>
  <GuestPrompt />
{/if}
