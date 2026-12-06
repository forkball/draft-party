<script lang="ts">
  import { nameMatches } from "#lib/artists/search.ts";
  import {
    lastfmArtistName,
    type AddArtistRequest,
    type AdminArtist,
    type AdminArtistsResponse,
  } from "@draft/api";
  import { resolve } from "$app/paths";
  import { TIER_COUNT } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import DeezerChecks from "./DeezerChecks.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    load,
    add,
    confirmDeezer,
  }: {
    load: () => Promise<AdminArtistsResponse>;
    add: (body: AddArtistRequest) => Promise<AdminArtist>;
    /** Keeps an artist's Deezer ID as an admin's: they've checked it's them. */
    confirmDeezer: (artist: AdminArtist) => Promise<AdminArtist>;
  } = $props();

  const uid = $props.id();
  const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);

  let artists = $state<AdminArtist[]>();
  let loadError = $state("");
  let filter = $state("");
  let showOutside = $state(false);

  let name = $state("");
  let tier = $state("");
  let adding = $state(false);
  let addError = $state("");
  let added = $state<AdminArtist>();

  function reload() {
    load().then(
      (loaded) => (artists = loaded.artists),
      (e) => (loadError = errorMessage(e)),
    );
  }
  reload();

  const shown = $derived(
    (artists ?? []).filter((a) => (showOutside || a.tier !== null) && nameMatches(a.name, filter)),
  );
  const outsideCount = $derived((artists ?? []).filter((a) => a.tier === null).length);

  /** What admins changed about an artist, as short labels. */
  function flags(artist: AdminArtist): string[] {
    const { decisions } = artist;
    return [
      decisions.tier !== null && "Pinned",
      decisions.name !== null && artist.lastfm !== null && "Renamed",
      decisions.genres !== null && "Own genres",
      // An API older than the web app (a preview against production) doesn't send it.
      decisions.decades != null && "Own decades",
      decisions.deezerId !== null &&
        (decisions.deezerId === artist.lastfm?.deezerId ? "Deezer checked" : "Own Deezer ID"),
      artist.deezerId === null && "No Deezer page",
      decisions.added && "Added",
      decisions.removed && "Removed",
      !artist.imported && !decisions.added && "Not in the import",
    ].filter((flag) => flag !== false);
  }

  // A pasted Last.fm link adds the artist it's for, spelled exactly as Last.fm spells them.
  const fromLink = $derived(lastfmArtistName(name));
  const nameToAdd = $derived(fromLink ?? name.trim());

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!nameToAdd) return;
    adding = true;
    addError = "";
    try {
      added = await add({ name: nameToAdd, ...(tier && { tier: Number(tier) }) });
      name = "";
      tier = "";
      reload();
    } catch (e) {
      addError = errorMessage(e);
    } finally {
      adding = false;
    }
  }
</script>

{#if artists}
  <DeezerChecks {artists} confirm={confirmDeezer} onconfirmed={reload} />
{/if}

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Add an artist</h2></Card.Title>
  </Card.Header>
  <Card.Content>
    <form class="flex flex-col gap-3 sm:flex-row sm:items-end" {onsubmit}>
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label for="{uid}-name">Name or Last.fm link</Label>
        <Input
          id="{uid}-name"
          class="h-10"
          bind:value={name}
          disabled={adding}
          autocomplete="off"
          aria-describedby="{uid}-add-help"
        />
      </div>
      <div class="flex min-w-0 flex-col gap-1.5">
        <Label for="{uid}-tier">Tier</Label>
        <select
          id="{uid}-tier"
          class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-48"
          bind:value={tier}
          disabled={adding}
        >
          <option value="">By listeners</option>
          {#each tiers as t (t)}
            <option value={String(t)}>{t}. {tierLabel(t)}</option>
          {/each}
        </select>
      </div>
      <Button type="submit" class="h-10" disabled={adding || !nameToAdd}>Add</Button>
    </form>
    <p id="{uid}-add-help" class="mt-2 text-xs text-muted-foreground">
      {#if fromLink}
        Adds <span class="font-medium text-foreground">{fromLink}</span>, as Last.fm spells them.
      {:else}
        A link to their Last.fm page gets their name exactly right.
      {/if}
      By listeners looks them up on Last.fm, with their genres and Deezer page. Pick a tier for someone
      Last.fm doesn't know.
    </p>
    {#if addError}<ErrorAlert class="mt-3" message={addError} />{/if}
    {#if added}
      <p class="mt-3 text-sm">
        Added <a href={resolve("/admin/artists/[id]", { id: added.id })}>{added.name}</a
        >{added.tier === null ? "" : `, as ${tierLabel(added.tier)}`}.
      </p>
    {/if}
  </Card.Content>
</Card.Root>

{#if loadError}<ErrorAlert message={loadError} />{/if}

<div class="flex flex-col gap-3">
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-filter">Find an artist</Label>
    <Input id="{uid}-filter" class="h-10" type="search" bind:value={filter} autocomplete="off" />
  </div>
  <label class="flex items-center gap-2 text-sm">
    <input type="checkbox" class="size-4 accent-primary" bind:checked={showOutside} />
    Show artists out of the catalog ({outsideCount})
  </label>
</div>

{#if artists === undefined}
  {#if !loadError}<p class="text-muted-foreground">Loading…</p>{/if}
{:else if shown.length === 0}
  <p class="text-muted-foreground">No artist matches “{filter.trim()}”.</p>
{:else}
  <Card.Root>
    <Card.Content>
      <ul class="flex flex-col divide-y" aria-label="Artists">
        {#each shown as artist (artist.id)}
          <li class="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <div class="flex min-w-0 flex-col gap-1">
              <a
                href={resolve("/admin/artists/[id]", { id: artist.id })}
                class="font-medium [overflow-wrap:anywhere]">{artist.name}</a
              >
              {#if flags(artist).length > 0}
                <div class="flex flex-wrap gap-1">
                  {#each flags(artist) as flag (flag)}
                    <Badge variant="outline">{flag}</Badge>
                  {/each}
                </div>
              {/if}
            </div>
            <span class="shrink-0 text-xs text-muted-foreground">
              {artist.tier === null ? "Out of the catalog" : tierLabel(artist.tier)}
            </span>
          </li>
        {/each}
      </ul>
    </Card.Content>
  </Card.Root>
{/if}
