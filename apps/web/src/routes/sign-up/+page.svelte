<script lang="ts">
  import { goto } from "$app/navigation";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { account } from "#lib/api/endpoints.ts";
  import AuthPage from "#lib/components/account/AuthPage.svelte";
  import SignUpForm from "#lib/components/account/SignUpForm.svelte";
  import { afterSignIn, authPage } from "#lib/session/return-room.ts";
</script>

<AuthPage title="Create an account">
  {#snippet children(room)}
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
  {/snippet}
</AuthPage>
