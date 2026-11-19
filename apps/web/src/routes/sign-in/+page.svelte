<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/account.svelte.ts";
  import { account } from "#lib/api.ts";
  import SignInForm from "#lib/components/account/SignInForm.svelte";
</script>

<svelte:head>
  <title>Sign in · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">Sign in</h1>

{#if accountState.account}
  <p>
    You're signed in as <strong>{accountState.account.username}</strong>.
    <a href={resolve("/account")}>Go to your account</a>
  </p>
{:else}
  <SignInForm
    signIn={(body) => account().signIn(body)}
    onsignedin={({ token, me }) => {
      accountState.signedIn(token, me);
      void goto(resolve("/"));
    }}
  />
  <p class="text-sm text-muted-foreground">
    New here? <a href={resolve("/sign-up")}>Create an account</a> to play as the same player on any device.
  </p>
{/if}
