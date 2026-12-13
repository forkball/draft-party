<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { account } from "#lib/api/endpoints.ts";
  import SignInForm from "#lib/components/account/SignInForm.svelte";
  import * as Alert from "#lib/components/ui/alert/index.ts";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import { afterSignIn, authPage, returnRoom } from "#lib/session/return-room.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  /** The room the player came to save. Read in the browser: the page is prerendered. */
  let room = $state<string | null>(null);
  onMount(() => (room = returnRoom(page.url)));
  /** Signed in, but the guest's rooms couldn't be moved: say so before going on. */
  let roomsLeftBehind = $state(false);
</script>

<svelte:head>
  <title>Sign in · Draft Party</title>
</svelte:head>

<PageHeading>Sign in</PageHeading>

{#if roomsLeftBehind}
  <Alert.Root>
    <Alert.Title>You're signed in, but your guest rooms didn't come with you</Alert.Title>
    <Alert.Description class="text-pretty">
      Something went wrong moving the rooms you played as a guest in this browser to your account.
      They haven't been deleted.
    </Alert.Description>
  </Alert.Root>
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignIn uses resolve() -->
  <a href={afterSignIn(room)} class={buttonVariants({ class: "self-start" })}>Continue</a>
{:else if accountState.account}
  <p>
    You're signed in as <strong>{accountState.account.username}</strong>.
    <a href={resolve("/account")}>Go to your account</a>
  </p>
{:else}
  <SignInForm
    signIn={(body) => account().signIn(body)}
    onsignedin={({ token, me, guestRoomsMoved }) => {
      if (guestRoomsMoved === false) roomsLeftBehind = true;
      accountState.signedIn(token, me);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- afterSignIn uses resolve()
      if (!roomsLeftBehind) void goto(afterSignIn(room));
    }}
  />
  <p class="text-sm text-muted-foreground">
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- authPage uses resolve(), with ?room= added -->
    New here? <a href={authPage("/sign-up", room)}>Create an account</a> to play as the same player on
    any device.
  </p>
{/if}
