<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { RoomCodeSchema } from "@draft/api";
  import { accountState } from "#lib/account.svelte.ts";
  import { account } from "#lib/api.ts";
  import SignUpForm from "#lib/components/account/SignUpForm.svelte";

  /** Back to the room the player came to save, or home. Read in the browser: the page is prerendered. */
  function afterSignUp() {
    const room = RoomCodeSchema.safeParse(page.url.searchParams.get("room"));
    return room.success ? goto(resolve("/vote/[code]", { code: room.data })) : goto(resolve("/"));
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
  </p>
{/if}
