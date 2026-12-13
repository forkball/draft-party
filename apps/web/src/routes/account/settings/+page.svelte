<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import { accountState } from "#lib/session/account.svelte.ts";
  import AccountForm from "#lib/components/account/AccountForm.svelte";
  import GuestPrompt from "#lib/components/account/GuestPrompt.svelte";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
</script>

<svelte:head>
  <title>Settings · Draft Party</title>
</svelte:head>

<a href={resolve("/account")} class="self-start text-sm">
  <ArrowLeftIcon class="mr-1 inline size-4 align-[-3px]" aria-hidden="true" />Account
</a>
<PageHeading>Settings</PageHeading>

{#if !accountState.loaded}
  <Loading spinner={false} />
{:else if accountState.account}
  <AccountForm
    account={accountState.account}
    save={(profile) => accountState.updateProfile(profile)}
    signOut={async () => {
      await accountState.signOut();
      await goto(resolve("/"));
    }}
  />
{:else}
  <GuestPrompt />
{/if}
