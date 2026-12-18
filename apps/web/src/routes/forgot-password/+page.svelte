<script lang="ts">
  import { resolve } from "$app/paths";
  import { account } from "#lib/api/endpoints.ts";
  import AuthPage from "#lib/components/account/AuthPage.svelte";
  import ForgotPasswordForm from "#lib/components/account/ForgotPasswordForm.svelte";

  let sent = $state(false);
</script>

<AuthPage title="Forgot your password?">
  {#if sent}
    <!-- Shown whatever was typed: "no account with that email" would tell anyone which addresses have accounts. -->
    <p>
      If that matches an account, we've emailed it a link to choose a new password. It works once
      and expires in an hour. Check your spam folder if it doesn't arrive in a few minutes.
    </p>
  {:else}
    <p class="text-muted-foreground">
      Enter the username or email you sign in with, and we'll email you a link to choose a new
      password.
    </p>
    <ForgotPasswordForm
      send={(body) => account().forgotPassword(body)}
      onsent={() => (sent = true)}
    />
  {/if}
  <p class="text-sm text-muted-foreground"><a href={resolve("/sign-in")}>Back to sign in</a></p>
</AuthPage>
