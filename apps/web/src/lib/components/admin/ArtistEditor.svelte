<script lang="ts">
  import {
    DECADES,
    deezerArtistUrl,
    parseDeezerId,
    type AdminArtist,
    type AdminArtistsResponse,
    type ArtistEditView,
    type Decade,
    type EditArtistRequest,
    type Genre,
  } from "@draft/api";
  import { formatNumber } from "#lib/format.ts";
  import { TIER_COUNT } from "@draft/game";
  import { adminChanges } from "#lib/artists/admin-changes.ts";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { GENRE_LABELS, decadeLabel, decadesLabel } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import ExternalLink from "../ExternalLink.svelte";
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
  /** An artist keeps at most this many genres. */
  const MAX_GENRES = 3;

  let artist = $state<AdminArtist | null>();
  let genreList = $state<string[]>([]);
  let edits = $state<ArtistEditView[]>();
  let error = $state("");
  let saved = $state(false);
  let busy = $state(false);

  // The form, seeded from the artist as drafts see them, and again after each save.
  let name = $state("");
  let genres = $state<string[]>([]);
  /** Whether their decades follow their top tracks, rather than an admin's. */
  let decadesAuto = $state(true);
  let decadeList = $state<Decade[]>([]);
  let tier = $state("");
  let deezer = $state("");
  let listed = $state(true);

  function reset(from: AdminArtist) {
    artist = from;
    name = from.name;
    genres = [...from.genres];
    decadesAuto = adminDecades(from) === null;
    decadeList = [...(from.decades ?? [])];
    tier = from.decisions.tier === null ? "" : String(from.decisions.tier);
    deezer = from.deezerId === null ? "" : String(from.deezerId);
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

  const nameMissing = $derived(name.trim() === "");
  /** The Deezer ID in the form: null for none, undefined for what isn't one. */
  const deezerValue = $derived(deezer.trim() === "" ? null : parseDeezerId(deezer));
  // An artist with a page keeps one: the API can only set another.
  const deezerInvalid = $derived(
    deezerValue === undefined || (deezerValue === null && artist?.deezerId != null),
  );
  const decadesMissing = $derived(!decadesAuto && decadeList.length === 0);
  const invalid = $derived(nameMissing || deezerInvalid || decadesMissing);

  // An API older than the web app (a preview against production) sends neither of these.
  const adminDecades = (a: AdminArtist) => a.decisions.decades ?? null;
  const trackDecades = $derived(artist ? (artist.trackDecades ?? artist.decades) : []);

  /** Only what the form changed, so a save doesn't undo someone else's edit to another field. */
  function changes(current: AdminArtist): EditArtistRequest {
    const body: EditArtistRequest = {};
    if (name.trim() !== current.name) body.name = name.trim();
    if (JSON.stringify(genres) !== JSON.stringify(current.genres)) body.genres = [...genres];
    const wasAuto = adminDecades(current) === null;
    if (decadesAuto !== wasAuto || (!decadesAuto && !sameDecades(decadeList, current.decades))) {
      body.decades = decadesAuto ? null : DECADES.filter((d) => decadeList.includes(d));
    }
    const tierValue = tier === "" ? null : Number(tier);
    if (tierValue !== current.decisions.tier) body.tier = tierValue;
    if (deezerValue != null && deezerValue !== current.deezerId) body.deezerId = deezerValue;
    if (listed !== (current.tier !== null)) body.listed = listed;
    return body;
  }

  const pending = $derived(artist ? Object.keys(changes(artist)).length > 0 : false);

  const sameDecades = (a: readonly Decade[], b: readonly Decade[]) =>
    a.length === b.length && a.every((d) => b.includes(d));

  function toggleDecade(decade: Decade, on: boolean) {
    decadesAuto = false;
    decadeList = on ? [...decadeList, decade] : decadeList.filter((d) => d !== decade);
  }

  function followTopTracks() {
    decadesAuto = true;
    decadeList = [...trackDecades];
  }

  // Added at the end: the first is the most fitting.
  function toggleGenre(genre: string, on: boolean) {
    genres = on ? [...genres, genre] : genres.filter((g) => g !== genre);
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!artist || !pending || invalid) return;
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

  const genreLabel = (genre: string) => GENRE_LABELS[genre as Genre] ?? genre;
  // An API older than the web app (a preview against production) sends neither of these.
  const popularity = (n: number | null | undefined) => (n == null ? "unknown" : formatNumber(n));
  const decades = $derived(artist?.decades ?? []);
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
      {artist.tier === null ? "Out of the catalog." : `${tierLabel(artist.tier)} in the catalog.`}
    </p>
  </header>

  <!-- What drafts use now. -->
  <dl
    class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm"
    aria-label="Now"
    data-testid="artist-now"
  >
    <dt class="text-muted-foreground">Genres</dt>
    <dd>{artist.genres.map(genreLabel).join(", ") || "None"}</dd>
    <dt class="text-muted-foreground">Decades</dt>
    <dd>
      {#if decades.length > 0}
        {decadesLabel(decades)}
      {:else}
        {adminDecades(artist) === null ? "Not known yet" : "None"}
      {/if}
    </dd>
    <dt class="text-muted-foreground">Deezer</dt>
    <dd>
      {#if artist.deezerId === null}
        None, so players get no sample of them
      {:else}
        <ExternalLink href={deezerArtistUrl(artist.deezerId)}>{artist.deezerId}</ExternalLink>
      {/if}
    </dd>
    <dt class="text-muted-foreground">Popularity</dt>
    <dd>
      {popularity(artist.listeners)}{artist.decisions.tier === null ? "" : ", but pinned to a tier"}
    </dd>
    <dt class="text-muted-foreground">Changed</dt>
    <dd>{adminChanges(artist).join(", ") || "Nothing"}</dd>
  </dl>

  <Card.Root>
    <Card.Header>
      <Card.Title><h2>Edit</h2></Card.Title>
      <Card.Description>Changes apply to the next draft that starts, and stay.</Card.Description>
    </Card.Header>
    <Card.Content>
      <form class="flex flex-col gap-5" {onsubmit}>
        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-name">Name</Label>
          <Input
            id="{uid}-name"
            class="h-10"
            bind:value={name}
            disabled={busy}
            autocomplete="off"
            aria-invalid={nameMissing}
          />
          {#if nameMissing}
            <span class="text-xs text-destructive">An artist needs a name.</span>
          {/if}
        </div>

        <fieldset class="flex min-w-0 flex-col gap-2" disabled={busy}>
          <legend class="mb-1.5 text-sm font-medium">Genres</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            {#each genreList as genre (genre)}
              {@const on = genres.includes(genre)}
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  checked={on}
                  disabled={!on && genres.length >= MAX_GENRES}
                  onchange={(e) => toggleGenre(genre, e.currentTarget.checked)}
                />
                {genreLabel(genre)}
              </label>
            {/each}
          </div>
          <span class="text-xs text-muted-foreground">Up to {MAX_GENRES}, most fitting first.</span>
        </fieldset>

        <fieldset class="flex min-w-0 flex-col gap-2" disabled={busy}>
          <legend class="mb-1.5 text-sm font-medium">Decades</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            {#each DECADES as decade (decade)}
              <label class="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  checked={decadeList.includes(decade)}
                  onchange={(e) => toggleDecade(decade, e.currentTarget.checked)}
                />
                {decadeLabel(decade)}
              </label>
            {/each}
          </div>
          <span class="text-xs text-muted-foreground">
            {#if decadesMissing}
              <span class="text-destructive">Pick at least one, or follow their top tracks.</span>
            {:else if decadesAuto}
              From their top tracks{trackDecades.length > 0 ? "" : ", once they're looked up"}. Pick
              others when a compilation's date put them in the wrong decade.
            {:else}
              Their top tracks say {trackDecades.length > 0
                ? decadesLabel(trackDecades)
                : "nothing yet"}.
              <button
                type="button"
                class="underline underline-offset-2 hover:text-foreground"
                onclick={followTopTracks}>Follow their top tracks</button
              >
            {/if}
          </span>
        </fieldset>

        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-tier">Tier</Label>
          <select
            id="{uid}-tier"
            class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-64"
            bind:value={tier}
            disabled={busy}
          >
            <option value="">By popularity</option>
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
            placeholder="https://www.deezer.com/artist/…"
            disabled={busy}
            autocomplete="off"
            aria-invalid={deezerInvalid}
            aria-describedby="{uid}-deezer-help"
          />
          <span id="{uid}-deezer-help" class="text-xs text-muted-foreground">
            {#if deezerValue === null && deezerInvalid}
              <span class="text-destructive"
                >Paste the link to their page on Deezer, or its ID.</span
              >
            {:else if deezerInvalid}
              <span class="text-destructive">
                That isn't an artist's page on Deezer. Copy the link from the artist's page in a
                browser, not a share link.
              </span>
            {:else}
              Their page on Deezer, where samples come from: the link, or its ID.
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
          <Button type="submit" disabled={busy || !pending || invalid}>Save</Button>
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
