<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { admin } from "#lib/api/endpoints.ts";
  import ArtistAdminList from "#lib/components/admin/ArtistAdminList.svelte";
</script>

<svelte:head>
  <title>Artists · Draft Party</title>
</svelte:head>

<p class="text-sm"><a href={resolve("/submissions")}>← Feedback</a></p>
<h1 class="text-2xl font-bold tracking-tight">Artists</h1>

{#if !accountState.loaded}
  <p class="text-muted-foreground">Loading…</p>
{:else if accountState.account?.isAdmin}
  <p class="text-muted-foreground">
    Every artist, in the catalog or out of it. Open one to change their name, genres, tier or Deezer
    page, take them out of the catalog, or see what's been changed.
  </p>
  <ArtistAdminList
    load={() => admin().artists()}
    add={(body) => admin().addArtist(body)}
    confirmDeezer={(artist) => admin().editArtist(artist.id, { deezerId: artist.deezerId })}
  />
{:else}
  <p>Only admins can edit artists.</p>
  <p><a href={resolve("/festival/artists")}>Browse the artists</a> instead.</p>
{/if}
