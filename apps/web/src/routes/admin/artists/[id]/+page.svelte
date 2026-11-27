<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { admin } from "#lib/api/endpoints.ts";
  import ArtistEditor from "#lib/components/admin/ArtistEditor.svelte";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Edit artist · Draft Party</title>
</svelte:head>

<p class="text-sm"><a href={resolve("/admin/artists")}>← Artists</a></p>

{#if !accountState.loaded}
  <p class="text-muted-foreground">Loading…</p>
{:else if accountState.account?.isAdmin}
  {#key data.id}
    <ArtistEditor
      artistId={data.id}
      load={() => admin().artists()}
      loadHistory={() => admin().artistEdits(data.id)}
      save={(body) => admin().editArtist(data.id, body)}
    />
  {/key}
{:else}
  <p>Only admins can edit artists.</p>
{/if}
