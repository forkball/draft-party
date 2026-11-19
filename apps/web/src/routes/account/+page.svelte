<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/account.svelte.ts";
  import AccountForm from "#lib/components/account/AccountForm.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
</script>

<svelte:head>
  <title>Account · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">Account</h1>

{#if !accountState.loaded}
  <p class="text-muted-foreground">Loading…</p>
{:else if accountState.account}
  <AccountForm
    account={accountState.account}
    save={(name) => accountState.setDisplayName(name)}
    signOut={async () => {
      await accountState.signOut();
      await goto(resolve("/"));
    }}
  />
{:else}
  <p>You're playing as a guest, so your rooms only live in this browser.</p>
  <div class="flex flex-wrap gap-3">
    <a href={resolve("/sign-up")} class={buttonVariants()}>Create an account</a>
    <a href={resolve("/sign-in")} class={buttonVariants({ variant: "outline" })}>Sign in</a>
  </div>
{/if}
