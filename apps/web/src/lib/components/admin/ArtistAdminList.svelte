<script lang="ts">
  import { nameMatches } from "#lib/artists/search.ts";
  import {
    DECADES,
    type AddArtistRequest,
    type AdminArtist,
    type AdminArtistsResponse,
    type Decade,
    type Genre,
  } from "@draft/api";
  import { resolve } from "$app/paths";
  import { TIER_COUNT } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { GENRE_LABELS, decadeLabel } from "#lib/rooms/settings.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import AddArtistDialog from "./AddArtistDialog.svelte";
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

  /** A tier filter: one of the catalog's tiers, or artists out of it. */
  type TierFilter = number | "out";
  const TIER_FILTERS: TierFilter[] = [
    ...Array.from({ length: TIER_COUNT }, (_, i) => i + 1),
    "out",
  ];

  let artists = $state<AdminArtist[]>();
  let genreList = $state<string[]>([]);
  let loadError = $state("");
  let added = $state<AdminArtist>();

  let search = $state("");
  let tiers = $state<TierFilter[]>([]);
  let genres = $state<string[]>([]);
  let decades = $state<Decade[]>([]);

  function reload() {
    load().then(
      (loaded) => {
        artists = loaded.artists;
        genreList = loaded.genres;
      },
      (e) => (loadError = errorMessage(e)),
    );
  }
  reload();

  // Within a group, any chosen value matches; across groups, all must. With no tier chosen,
  // it's the catalog: artists out of it are rarely what an admin is after.
  const tierMatches = (a: AdminArtist, chosen: TierFilter[]) =>
    chosen.length === 0 ? a.tier !== null : chosen.includes(a.tier ?? "out");
  const genreMatches = (a: AdminArtist, chosen: string[]) =>
    chosen.length === 0 || chosen.some((g) => a.genres.includes(g));
  // An API older than the web app (a preview against production) may send no decades.
  const decadeMatches = (a: AdminArtist, chosen: Decade[]) =>
    chosen.length === 0 || chosen.some((d) => (a.decades ?? []).includes(d));

  function matches(
    a: AdminArtist,
    f: { tiers?: TierFilter[]; genres?: string[]; decades?: Decade[] } = {},
  ) {
    return (
      nameMatches(a.name, search) &&
      tierMatches(a, f.tiers ?? tiers) &&
      genreMatches(a, f.genres ?? genres) &&
      decadeMatches(a, f.decades ?? decades)
    );
  }

  const shown = $derived((artists ?? []).filter((a) => matches(a)));
  const filtering = $derived(
    search.trim() !== "" || tiers.length + genres.length + decades.length > 0,
  );

  // Each chip counts what picking it alone in its group would show, given the other groups.
  const count = (f: Parameters<typeof matches>[1]) =>
    (artists ?? []).filter((a) => matches(a, f)).length;

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function clear() {
    search = "";
    tiers = [];
    genres = [];
    decades = [];
  }

  const tierFilterLabel = (t: TierFilter) => (t === "out" ? "Out of the catalog" : tierLabel(t));
  const genreLabel = (genre: string) => GENRE_LABELS[genre as Genre] ?? genre;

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

  function onadded(artist: AdminArtist) {
    added = artist;
    reload();
  }
</script>

{#snippet chips<T>(
  legend: string,
  values: readonly T[],
  chosen: T[],
  label: (value: T) => string,
  countFor: (value: T) => number,
  onpick: (value: T) => void,
)}
  <fieldset class="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-3">
    <legend
      class="float-left mb-1.5 w-20 shrink-0 text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:mb-0"
    >
      {legend}
    </legend>
    <div class="flex flex-wrap gap-1.5">
      {#each values as value (value)}
        {@const on = chosen.includes(value)}
        <Button
          type="button"
          size="sm"
          variant={on ? "default" : "outline"}
          class="h-7 rounded-full px-2.5 text-xs"
          aria-pressed={on}
          onclick={() => onpick(value)}
        >
          {label(value)}
          <span class={on ? "opacity-70" : "text-muted-foreground"}>{countFor(value)}</span>
        </Button>
      {/each}
    </div>
  </fieldset>
{/snippet}

{#if artists}
  <DeezerChecks {artists} confirm={confirmDeezer} onconfirmed={reload} />
{/if}

{#if loadError}<ErrorAlert message={loadError} />{/if}

<Card.Root>
  <Card.Content class="flex flex-col gap-4">
    <div class="flex items-end gap-3">
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label for="{uid}-search">Find an artist</Label>
        <Input
          id="{uid}-search"
          class="h-10"
          type="search"
          bind:value={search}
          autocomplete="off"
        />
      </div>
      <Button variant="outline" class="h-10 shrink-0" disabled={!filtering} onclick={clear}>
        Clear filters
      </Button>
    </div>
    {@render chips(
      "Tier",
      TIER_FILTERS,
      tiers,
      tierFilterLabel,
      (t) => count({ tiers: [t] }),
      (t) => (tiers = toggle(tiers, t)),
    )}
    {#if genreList.length > 0}
      {@render chips(
        "Genres",
        genreList,
        genres,
        genreLabel,
        (g) => count({ genres: [g] }),
        (g) => (genres = toggle(genres, g)),
      )}
    {/if}
    {@render chips(
      "Decades",
      DECADES,
      decades,
      decadeLabel,
      (d) => count({ decades: [d] }),
      (d) => (decades = toggle(decades, d)),
    )}
  </Card.Content>
</Card.Root>

{#if artists === undefined}
  {#if !loadError}<p class="text-muted-foreground">Loading…</p>{/if}
{:else}
  <div class="flex items-center justify-between gap-3">
    <p class="text-sm text-muted-foreground" aria-live="polite">
      {shown.length}
      {shown.length === 1 ? "artist" : "artists"}
    </p>
    <AddArtistDialog {add} {onadded} />
  </div>
  {#if added}
    <p class="text-sm" role="status">
      Added <a href={resolve("/admin/artists/[id]", { id: added.id })}>{added.name}</a
      >{added.tier === null ? "" : `, as ${tierLabel(added.tier)}`}.
    </p>
  {/if}

  {#if shown.length === 0}
    <p class="text-muted-foreground">No artist matches these filters.</p>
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
{/if}
