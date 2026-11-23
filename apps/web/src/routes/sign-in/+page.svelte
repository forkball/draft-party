<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/account.svelte.ts";
  import { account } from "#lib/api.ts";
  import SignInForm from "#lib/components/account/SignInForm.svelte";
  import { afterSignIn, authPage, returnRoom } from "#lib/return-room.ts";

  /** The room the player came to save. Read in the browser: the page is prerendered. */
  let room = $state<string | null>(null);
  onMount(() => (room = returnRoom(page.url)));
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
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignIn uses resolve()
      void goto(afterSignIn(room));
    }}
  />
  <p class="text-sm text-muted-foreground">
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- authPage uses resolve(), with ?room= added -->
    New here? <a href={authPage("/sign-up", room)}>Create an account</a> to play as the same player on
    any device.
  </p>
{/if}
