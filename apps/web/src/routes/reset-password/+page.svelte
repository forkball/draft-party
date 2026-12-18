<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { account } from "#lib/api/endpoints.ts";
  import ResetPasswordForm from "#lib/components/account/ResetPasswordForm.svelte";
  import ErrorAlert from "#lib/components/ui/ErrorAlert.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import { codeMessage, errorMessage } from "#lib/errors.ts";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { ApiError } from "#lib/api/client.ts";

  /** Read in the browser, since the page is prerendered; the link's token is only in its URL. */
  let token = $state("");
  let link = $state<"checking" | "usable" | "expired">("checking");
  let failed = $state("");

  onMount(() => {
    token = page.url.searchParams.get("token") ?? "";
    account()
      .checkReset(token)
      .then(
        () => (link = "usable"),
        (error: unknown) => {
          if (error instanceof ApiError && error.code === "reset_link_expired") link = "expired";
          else failed = errorMessage(error);
        },
      );
  });
</script>

<svelte:head>
  <title>Choose a new password · Draft Party</title>
  <!-- The token is in this page's URL: send no part of it to any site a link here opens. -->
  <meta name="referrer" content="no-referrer" />
</svelte:head>

<PageHeading>Choose a new password</PageHeading>

{#if failed}
  <ErrorAlert message={failed} />
{:else if link === "checking"}
  <Loading />
{:else if link === "expired"}
  <p>{codeMessage("reset_link_expired")}</p>
  <a href={resolve("/forgot-password")} class={buttonVariants({ class: "self-start" })}>
    Send a new link
  </a>
{:else}
  <ResetPasswordForm
    reset={(password) => account().resetPassword({ token, password })}
    onsignedin={({ token: accountToken, me }) => {
      accountState.signedIn(accountToken, me);
      void goto(resolve("/"));
    }}
  />
{/if}
