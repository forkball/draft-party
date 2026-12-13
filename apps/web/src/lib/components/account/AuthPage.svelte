<script lang="ts">
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { returnRoom } from "#lib/session/return-room.ts";
  import PageHeading from "../ui/PageHeading.svelte";

  /**
   * A page for signing in or up: the form for a signed-out player, or a link to
   * their account. `interrupt`, when given, shows in place of both. Each gets the
   * room the player came to save.
   */
  let {
    title,
    children,
    interrupt,
  }: {
    title: string;
    children: Snippet<[room: string | null]>;
    interrupt?: Snippet<[room: string | null]>;
  } = $props();

  /** Read in the browser: the page is prerendered. */
  let room = $state<string | null>(null);
  onMount(() => (room = returnRoom(page.url)));
</script>

<svelte:head>
  <title>{title} · Draft Party</title>
</svelte:head>

<PageHeading>{title}</PageHeading>

{#if interrupt}
  {@render interrupt(room)}
{:else if accountState.account}
  <p>
    You're signed in as <strong>{accountState.account.username}</strong>.
    <a href={resolve("/account")}>Go to your account</a>
  </p>
{:else}
  {@render children(room)}
{/if}
