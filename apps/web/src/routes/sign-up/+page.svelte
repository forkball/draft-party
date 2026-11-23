<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { RoomCodeSchema } from "@draft/api";
  import { accountState } from "#lib/account.svelte.ts";
  import { account } from "#lib/api.ts";
  import SignUpForm from "#lib/components/account/SignUpForm.svelte";

  /** The room the player came to save. Read in the browser: the page is prerendered. */
  let room = $state<string | null>(null);
  onMount(() => {
    const parsed = RoomCodeSchema.safeParse(page.url.searchParams.get("room"));
    room = parsed.success ? parsed.data : null;
  });

  /** Back to the room the player came to save, or home. */
  function afterSignUp() {
    return room ? goto(resolve("/vote/[code]", { code: room })) : goto(resolve("/"));
  }
</script>

<svelte:head>
  <title>Create an account · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">Create an account</h1>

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
      void afterSignUp();
    }}
  />
  <p class="text-sm text-muted-foreground">
    Already have one? <a href={resolve("/sign-in")}>Sign in</a>
    {#if room}<br />Signing in doesn't bring this draft with it: only a new account does.{/if}
  </p>
{/if}
