<script lang="ts">
  import type { ArtistSuggestionKind, CatalogArtist } from "@draft/api";
  import { resolve } from "$app/paths";
  import { artists as artistsApi } from "#lib/api/endpoints.ts";
  import { buttonVariants } from "../ui/button/index.ts";
  import SuggestionForm from "./SuggestionForm.svelte";
  import PageHeading from "../ui/PageHeading.svelte";

  let {
    artists,
    kind,
    artistId = "",
  }: {
    artists: CatalogArtist[];
    /** What the form opens on. */
    kind: ArtistSuggestionKind;
    artistId?: string;
  } = $props();

  let sent = $state(false);
  // A new form each time, so "Suggest another" starts clean.
  let round = $state(0);
</script>

<svelte:head>
  <title>Suggest a change · Draft Party</title>
</svelte:head>

<PageHeading>Suggest a change</PageHeading>

{#if sent}
  <div class="flex flex-col gap-4" role="status">
    <p>Thanks! An admin reviews every suggestion, and the ones they accept change the catalog.</p>
    <div class="flex flex-wrap gap-3">
      <button
        type="button"
        class={buttonVariants()}
        onclick={() => {
          sent = false;
          round++;
        }}
      >
        Suggest another
      </button>
      <a href={resolve("/submissions")} class={buttonVariants({ variant: "outline" })}>
        All submissions
      </a>
    </div>
  </div>
{:else}
  <p class="text-muted-foreground">
    For the festival catalog. Tiers come from a ranking of the whole catalog, so moving one artist
    up nudges others down.
  </p>
  {#key `${kind}:${artistId}:${round}`}
    <SuggestionForm
      {artists}
      {kind}
      {artistId}
      submit={(body) => artistsApi().suggest(body)}
      onsubmitted={() => (sent = true)}
    />
  {/key}
{/if}
