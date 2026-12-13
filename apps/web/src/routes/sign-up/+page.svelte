<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { account } from "#lib/api/endpoints.ts";
  import SignUpForm from "#lib/components/account/SignUpForm.svelte";
  import { afterSignIn, authPage, returnRoom } from "#lib/session/return-room.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  /** The room the player came to save. Read in the browser: the page is prerendered. */
  let room = $state<string | null>(null);
  onMount(() => (room = returnRoom(page.url)));
</script>

<svelte:head>
  <title>Create an account · Draft Party</title>
</svelte:head>

<PageHeading>Create an account</PageHeading>

{#if accountState.account}
  <p>
    You're signed in as <strong>{accountState.account.username}</strong>.
    <a href={resolve("/account")}>Go to your account</a>
  </p>
{:else}
  <p class="text-muted-foreground">
    Play as the same player on any device. The rooms you've played in this browser come with you.
  </p>
  <SignUpForm
    signUp={(body) => account().signUp(body)}
    onsignedin={({ token, me }) => {
      accountState.signedIn(token, me);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignIn uses resolve()
      void goto(afterSignIn(room));
    }}
  />
  <p class="text-sm text-muted-foreground">
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- authPage uses resolve(), with ?room= added -->
    Already have one? <a href={authPage("/sign-in", room)}>Sign in</a>
  </p>
{/if}
