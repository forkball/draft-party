<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { admin } from "#lib/api/endpoints.ts";
  import ArtistAdminList from "#lib/components/admin/ArtistAdminList.svelte";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
</script>

<svelte:head>
  <title>Artists · Draft Party</title>
</svelte:head>

<p class="text-sm"><a href={resolve("/submissions")}>← Feedback</a></p>
<PageHeading>Artists</PageHeading>

{#if !accountState.loaded}
  <Loading spinner={false} />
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
