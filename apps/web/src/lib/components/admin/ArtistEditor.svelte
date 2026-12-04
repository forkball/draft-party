<script lang="ts">
  import type {
    AdminArtist,
    AdminArtistsResponse,
    ArtistEditView,
    EditArtistRequest,
  } from "@draft/api";
  import { TIER_COUNT } from "@draft/game";
  import { deezerArtistUrl, parseDeezerId } from "#lib/deezer.ts";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";
  import ArtistHistory from "./ArtistHistory.svelte";

  let {
    artistId,
    load,
    loadHistory,
    save,
  }: {
    artistId: string;
    load: () => Promise<AdminArtistsResponse>;
    loadHistory: () => Promise<ArtistEditView[]>;
    save: (body: EditArtistRequest) => Promise<AdminArtist>;
  } = $props();

  const uid = $props.id();
  const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);
  /** An artist keeps at most this many genres, as in the import. */
  const MAX_GENRES = 3;

  let artist = $state<AdminArtist | null>();
  let genreList = $state<string[]>([]);
  let edits = $state<ArtistEditView[]>();
  let error = $state("");
  let saved = $state(false);
  let busy = $state(false);

  // The form, seeded from the artist and again after each save.
  let name = $state("");
  let importGenres = $state(true);
  let genres = $state<string[]>([]);
  let tier = $state("");
  let deezer = $state("");
  let listed = $state(true);

  function reset(from: AdminArtist) {
    artist = from;
    name = from.decisions.name ?? "";
    importGenres = from.decisions.genres === null;
    genres = from.decisions.genres ?? from.lastfm?.genres ?? [];
    tier = from.decisions.tier === null ? "" : String(from.decisions.tier);
    deezer = from.decisions.deezerId === null ? "" : String(from.decisions.deezerId);
    listed = from.tier !== null;
  }

  function refreshHistory() {
    loadHistory().then(
      (loaded) => (edits = loaded),
      (e) => (error = errorMessage(e)),
    );
  }

  function loadArtist() {
    load().then(
      (loaded) => {
        genreList = loaded.genres;
        const found = loaded.artists.find((a) => a.id === artistId);
        if (found) {
          reset(found);
          refreshHistory();
        } else {
          artist = null;
        }
      },
      (e) => (error = errorMessage(e)),
    );
  }
  loadArtist();

  /** The Deezer ID in the form: null for the import's, undefined for what isn't one. */
  const deezerValue = $derived(deezer.trim() === "" ? null : parseDeezerId(deezer));

  /** Only what the form changed, so a save doesn't undo someone else's edit to another field. */
  function changes(current: AdminArtist): EditArtistRequest {
    const body: EditArtistRequest = {};
    const nameValue = name.trim() === "" ? null : name.trim();
    if (nameValue !== current.decisions.name) body.name = nameValue;
    const genresValue = importGenres ? null : genres;
    if (JSON.stringify(genresValue) !== JSON.stringify(current.decisions.genres)) {
      body.genres = genresValue;
    }
    const tierValue = tier === "" ? null : Number(tier);
    if (tierValue !== current.decisions.tier) body.tier = tierValue;
    if (deezerValue !== undefined && deezerValue !== current.decisions.deezerId) {
      body.deezerId = deezerValue;
    }
    if (listed !== (current.tier !== null)) body.listed = listed;
    return body;
  }

  const pending = $derived(
    artist ? deezerValue !== undefined && Object.keys(changes(artist)).length > 0 : false,
  );

  function toggleGenre(genre: string, on: boolean) {
    genres = on ? [...genres, genre] : genres.filter((g) => g !== genre);
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!artist || !pending) return;
    busy = true;
    error = "";
    saved = false;
    try {
      reset(await save(changes(artist)));
      saved = true;
      refreshHistory();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  const listeners = (n: number | null) => (n === null ? "unknown" : n.toLocaleString());
</script>

{#if error}<ErrorAlert message={error} />{/if}

{#if artist === undefined}
  {#if !error}<p class="text-muted-foreground">Loading…</p>{/if}
{:else if artist === null}
  <p>There's no artist with that id.</p>
{:else}
  <header class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{artist.name}</h1>
    <p class="text-muted-foreground">
      {artist.tier === null
        ? artist.decisions.removed
          ? "Out of the catalog: removed by an admin."
          : "Out of the catalog: the latest import doesn't have them."
        : `${tierLabel(artist.tier)} in the catalog.`}
    </p>
    <p class="text-sm text-muted-foreground">
      {#if artist.deezerId === null}
        No Deezer page, so players get no sample of them.
      {:else}
        Samples come from
        <!-- eslint-disable svelte/no-navigation-without-resolve -- an external link, not a route -->
        <a href={deezerArtistUrl(artist.deezerId)} target="_blank" rel="noopener noreferrer"
          >their page on Deezer<span class="sr-only"> (opens in a new tab)</span></a
        >.
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    </p>
  </header>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>From the import</h2></Card.Title>
    </Card.Header>
    <Card.Content class="text-sm">
      {#if artist.lastfm}
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt class="text-muted-foreground">Name</dt>
          <dd class="[overflow-wrap:anywhere]">{artist.lastfm.name}</dd>
          <dt class="text-muted-foreground">Listeners</dt>
          <dd>{listeners(artist.lastfm.listeners)}</dd>
          <dt class="text-muted-foreground">Genres</dt>
          <dd>{artist.lastfm.genres.join(", ") || "none"}</dd>
          <dt class="text-muted-foreground">Deezer</dt>
          <dd>
            {#if artist.lastfm.deezerId === null}
              none found
            {:else}
              <!-- eslint-disable svelte/no-navigation-without-resolve -- an external link, not a route -->
              <a
                href={deezerArtistUrl(artist.lastfm.deezerId)}
                target="_blank"
                rel="noopener noreferrer"
                >{artist.lastfm.deezerId}<span class="sr-only"> (opens in a new tab)</span></a
              >
              <!-- eslint-enable svelte/no-navigation-without-resolve -->
            {/if}
          </dd>
          <dt class="text-muted-foreground">In the latest import</dt>
          <dd>{artist.imported ? "Yes" : "No"}</dd>
        </dl>
      {:else}
        <p class="text-muted-foreground">No import has had them: an admin added them.</p>
      {/if}
    </Card.Content>
  </Card.Root>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Edit</h2></Card.Title>
      <Card.Description>
        Changes apply to the next draft that starts. No import undoes them.
      </Card.Description>
    </Card.Header>
    <Card.Content>
      <form class="flex flex-col gap-5" {onsubmit}>
        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-name">Name</Label>
          <Input
            id="{uid}-name"
            class="h-10"
            bind:value={name}
            placeholder={artist.lastfm?.name ?? ""}
            disabled={busy}
            autocomplete="off"
          />
          {#if artist.lastfm}
            <span class="text-xs text-muted-foreground">Leave it empty for the import's.</span>
          {/if}
        </div>

        <fieldset class="flex min-w-0 flex-col gap-2" disabled={busy}>
          <legend class="mb-1.5 text-sm font-medium">Genres</legend>
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" class="size-4 accent-primary" bind:checked={importGenres} />
            The import's
          </label>
          <div class="flex flex-wrap gap-x-4 gap-y-2 pl-6">
            {#each genreList as genre (genre)}
              {@const on = genres.includes(genre)}
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  checked={on}
                  disabled={importGenres || (!on && genres.length >= MAX_GENRES)}
                  onchange={(e) => toggleGenre(genre, e.currentTarget.checked)}
                />
                {genre}
              </label>
            {/each}
          </div>
        </fieldset>

        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-tier">Tier</Label>
          <select
            id="{uid}-tier"
            class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-64"
            bind:value={tier}
            disabled={busy}
          >
            <option value="">Set by listeners</option>
            {#each tiers as t (t)}
              <option value={String(t)}>{t}. {tierLabel(t)}</option>
            {/each}
          </select>
        </div>

        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-deezer">Deezer</Label>
          <Input
            id="{uid}-deezer"
            class="h-10"
            bind:value={deezer}
            placeholder={artist.lastfm?.deezerId
              ? String(artist.lastfm.deezerId)
              : "https://www.deezer.com/artist/…"}
            disabled={busy}
            autocomplete="off"
            aria-invalid={deezerValue === undefined}
            aria-describedby="{uid}-deezer-help"
          />
          <span id="{uid}-deezer-help" class="text-xs text-muted-foreground">
            {#if deezerValue === undefined}
              <span class="text-destructive">
                That isn't an artist's page on Deezer. Copy the link from the artist's page in a
                browser, not a share link.
              </span>
            {:else}
              Where their samples come from: the link to their page on Deezer, or its ID.
              {#if artist.lastfm}Leave it empty for the import's.{/if}
            {/if}
          </span>
        </div>

        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="size-4 accent-primary"
            bind:checked={listed}
            disabled={busy}
          />
          In the catalog
        </label>

        <div class="flex items-center gap-3">
          <Button type="submit" disabled={busy || !pending}>Save</Button>
          {#if saved && !pending}<span class="text-sm text-muted-foreground">Saved.</span>{/if}
        </div>
      </form>
    </Card.Content>
  </Card.Root>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>History</h2></Card.Title>
    </Card.Header>
    <Card.Content>
      {#if edits === undefined}
        <p class="text-muted-foreground">Loading…</p>
      {:else}
        <ArtistHistory {edits} />
      {/if}
    </Card.Content>
  </Card.Root>
{/if}
