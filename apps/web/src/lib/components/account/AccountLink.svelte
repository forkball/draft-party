<script lang="ts">
  import type { AccountView } from "@draft/api";
  import { resolve } from "$app/paths";

  let {
    account,
    loaded,
  }: {
    account: AccountView | null;
    /** Whether it's known yet who this browser is. */
    loaded: boolean;
  } = $props();
</script>

<!-- Nothing until it's known, rather than "Sign in" flashing for a signed-in player. -->
{#if loaded}
  {#if account}
    <a href={resolve("/account")} class="text-sm">Account</a>
  {:else}
    <a href={resolve("/sign-in")} class="text-sm">Sign in</a>
  {/if}
{/if}
