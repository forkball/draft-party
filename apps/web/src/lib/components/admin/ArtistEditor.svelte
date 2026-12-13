<script lang="ts">
  import { decadeLabel, genreLabel, tierLabel } from "@draft/festival";
  import {
    DECADES,
    deezerArtistUrl,
    parseDeezerId,
    type AdminArtist,
    type AdminArtistsResponse,
    type ArtistEditView,
    type Decade,
    type EditArtistRequest,
  } from "@draft/api";
  import { formatNumber } from "#lib/format.ts";
  import { adminChanges } from "#lib/artists/admin-changes.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { decadesLabel } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import ExternalLink from "../ui/ExternalLink.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";
  import ArtistHistory from "./ArtistHistory.svelte";
  import PageHeading from "../ui/PageHeading.svelte";
  import Loading from "../ui/Loading.svelte";
  import ToggleGroup from "../ui/ToggleGroup.svelte";
  import { toggled } from "#lib/toggle.ts";
  import TierSelect from "./TierSelect.svelte";
  import Checkbox from "../ui/Checkbox.svelte";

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

  function toggleDecade(decade: Decade) {
    decadesAuto = false;
    decadeList = toggled(decadeList, decade);
  }

  function followTopTracks() {
    decadesAuto = true;
    decadeList = [...trackDecades];
  }

  // Added at the end: the first is the most fitting.
  function toggleGenre(genre: string) {
    genres = toggled(genres, genre);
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

  // An API older than the web app (a preview against production) sends neither of these.
  const popularity = (n: number | null | undefined) => (n == null ? "unknown" : formatNumber(n));
  const decades = $derived(artist?.decades ?? []);
</script>

{#if error}<ErrorAlert message={error} />{/if}

{#if artist === undefined}
  {#if !error}<Loading spinner={false} />{/if}
{:else if artist === null}
  <p>There's no artist with that id.</p>
{:else}
  <header class="flex flex-col gap-1">
    <PageHeading class="[overflow-wrap:anywhere]">{artist.name}</PageHeading>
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
          <ToggleGroup
            values={genreList}
            chosen={genres}
            label={genreLabel}
            onpick={toggleGenre}
            disabled={(genre) => !genres.includes(genre) && genres.length >= MAX_GENRES}
          />
          <span class="text-xs text-muted-foreground">Up to {MAX_GENRES}, most fitting first.</span>
        </fieldset>

        <fieldset class="flex min-w-0 flex-col gap-2" disabled={busy}>
          <legend class="mb-1.5 text-sm font-medium">Decades</legend>
          <ToggleGroup
            values={DECADES}
            chosen={decadeList}
            label={decadeLabel}
            onpick={toggleDecade}
          />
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
              <Button
                variant="link"
                class="h-auto p-0 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                onclick={followTopTracks}>Follow their top tracks</Button
              >
            {/if}
          </span>
        </fieldset>

        <div class="flex min-w-0 flex-col gap-1.5">
          <Label for="{uid}-tier">Tier</Label>
          <TierSelect id="{uid}-tier" class="sm:w-64" bind:value={tier} disabled={busy}>
            {#snippet first()}<option value="">By popularity</option>{/snippet}
          </TierSelect>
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

        <Checkbox bind:checked={listed} disabled={busy}>In the catalog</Checkbox>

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
        <Loading spinner={false} />
      {:else}
        <ArtistHistory {edits} />
      {/if}
    </Card.Content>
  </Card.Root>
{/if}
