<script lang="ts">
  import { GENRE_LABELS, tierLabel } from "@draft/festival";
  import {
    GENRES,
    type ArtistSuggestionKind,
    type ArtistSuggestionRequest,
    type CatalogArtist,
    type Genre,
  } from "@draft/api";
  import { TIERS } from "@draft/game";
  import { onMount } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import { genresLabel } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import ArtistPicker from "./ArtistPicker.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";
  import GroupTitle from "../ui/GroupTitle.svelte";
  import ToggleGroup from "../ui/ToggleGroup.svelte";
  import { toggled } from "#lib/toggle.ts";
  import Textarea from "../ui/Textarea.svelte";

  let {
    artists,
    kind: initialKind = "tier",
    artistId: initialArtistId = "",
    submit,
    onsubmitted,
  }: {
    /** The catalog, headliners first. */
    artists: CatalogArtist[];
    kind?: ArtistSuggestionKind;
    /** The artist the player came from, if any. */
    artistId?: string;
    submit: (body: ArtistSuggestionRequest) => Promise<unknown>;
    onsubmitted: () => void;
  } = $props();

  const uid = $props.id();
  const KIND_LABELS: Record<ArtistSuggestionKind, string> = {
    tier: "Move an artist to another tier",
    add: "Add an artist",
    remove: "Remove an artist",
    genres: "Change an artist's genres",
    other: "Something else",
  };
  /** An artist can have at most this many genres. */
  const MAX_GENRES = 3;

  // Seeded once from the page: the form is the player's to change after that.
  // svelte-ignore state_referenced_locally
  let kind = $state<ArtistSuggestionKind>(initialKind);
  // svelte-ignore state_referenced_locally
  let artistId = $state(artists.some((a) => a.id === initialArtistId) ? initialArtistId : "");
  let tier = $state("");
  let name = $state("");
  /** The genres for a genre change, most fitting first: the order they're picked in. */
  let genres = $state<Genre[]>([]);
  let note = $state("");
  let busy = $state(false);
  let error = $state("");

  // Server-rendered, and the radio buttons and the artist picker do nothing until the
  // page hydrates. Until then they're off, rather than ignoring taps.
  let hydrated = $state(false);
  onMount(() => (hydrated = true));
  const locked = $derived(busy || !hydrated);

  const artist = $derived(artists.find((a) => a.id === artistId));

  // A genre change starts from the artist's genres, and changes from there.
  let genresFor: string | undefined;
  $effect.pre(() => {
    if (kind !== "genres" || genresFor === artistId) return;
    genresFor = artistId;
    genres = artist ? [...artist.genres] : [];
  });

  const sameGenres = $derived(
    !!artist &&
      artist.genres.length === genres.length &&
      genres.every((genre) => artist.genres.includes(genre)),
  );

  function toggleGenre(genre: Genre) {
    genres = toggled(genres, genre);
  }

  // A tier that's now the artist's own would be turned away, so it isn't offered.
  $effect(() => {
    if (kind === "tier" && artist && Number(tier) === artist.tier) tier = "";
  });

  const ready = $derived(
    kind === "tier"
      ? !!artist && tier !== ""
      : kind === "add"
        ? name.trim() !== ""
        : kind === "remove"
          ? !!artist
          : kind === "genres"
            ? !!artist && genres.length > 0 && !sameGenres
            : note.trim() !== "",
  );

  function body(): ArtistSuggestionRequest {
    const trimmed = note.trim();
    const withNote = trimmed ? { note: trimmed } : {};
    switch (kind) {
      case "tier":
        return { kind, artistId, tier: Number(tier), ...withNote };
      case "add":
        return { kind, name: name.trim(), ...(tier && { tier: Number(tier) }), ...withNote };
      case "remove":
        return { kind, artistId, ...withNote };
      case "genres":
        return { kind, artistId, genres: [...genres], ...withNote };
      case "other":
        return { kind, ...(artistId && { artistId }), note: trimmed };
    }
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    busy = true;
    error = "";
    try {
      await submit(body());
      onsubmitted();
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-6" {onsubmit}>
  <fieldset class="min-w-0" disabled={locked}>
    <GroupTitle as="legend" id="{uid}-kind" class="mb-3">What would you change?</GroupTitle>
    <RadioGroup.Root
      class="flex flex-col gap-3"
      aria-labelledby="{uid}-kind"
      disabled={locked}
      bind:value={
        () => kind,
        (v) => {
          kind = v as ArtistSuggestionKind;
          // An error about the last kind of suggestion says nothing about this one.
          error = "";
        }
      }
    >
      {#each Object.entries(KIND_LABELS) as [value, label] (value)}
        <div class="flex items-center gap-2">
          <RadioGroup.Item {value} id="{uid}-{value}" />
          <Label for="{uid}-{value}" class="font-normal">{label}</Label>
        </div>
      {/each}
    </RadioGroup.Root>
  </fieldset>

  {#if kind !== "add"}
    <div class="flex min-w-0 flex-col gap-1.5">
      <Label for="{uid}-artist">
        {kind === "other" ? "Artist (optional)" : "Artist"}
      </Label>
      <ArtistPicker
        {artists}
        id="{uid}-artist"
        disabled={locked}
        optional={kind === "other"}
        bind:value={artistId}
      />
    </div>
  {:else}
    <div class="flex min-w-0 flex-col gap-1.5">
      <Label for="{uid}-name">Artist name</Label>
      <Input
        id="{uid}-name"
        class="h-10"
        bind:value={name}
        disabled={locked}
        required
        maxlength={100}
        autocomplete="off"
      />
    </div>
  {/if}

  {#if kind === "genres" && artist}
    <fieldset class="min-w-0" disabled={locked}>
      <GroupTitle as="legend" class="mb-3">Their genres</GroupTitle>
      <p id="{uid}-genres-hint" class="mb-3 text-sm text-muted-foreground">
        Now: {artist.genres.length > 0 ? genresLabel(artist.genres) : "none"}. Pick up to {MAX_GENRES},
        most fitting first.
      </p>
      <ToggleGroup
        values={GENRES}
        chosen={genres}
        label={(genre) => GENRE_LABELS[genre]}
        onpick={toggleGenre}
        disabled={(genre) => locked || (!genres.includes(genre) && genres.length >= MAX_GENRES)}
        aria-describedby="{uid}-genres-hint"
      />
    </fieldset>
  {/if}

  {#if kind === "tier" || kind === "add"}
    <fieldset class="min-w-0" disabled={locked}>
      <GroupTitle as="legend" id="{uid}-tier" class="mb-3">
        {kind === "tier" ? "Where they belong" : "Where they'd fit (optional)"}
      </GroupTitle>
      <RadioGroup.Root
        class="flex flex-col gap-3"
        aria-labelledby="{uid}-tier"
        disabled={locked}
        bind:value={tier}
      >
        {#each TIERS as t (t)}
          {@const current = kind === "tier" && artist?.tier === t}
          <div class="flex items-center gap-2">
            <RadioGroup.Item value={String(t)} id="{uid}-tier-{t}" disabled={current} />
            <Label
              for="{uid}-tier-{t}"
              class="font-normal {current ? 'text-muted-foreground' : ''}"
            >
              {t}. {tierLabel(t)}{current ? " (now)" : ""}
            </Label>
          </div>
        {/each}
      </RadioGroup.Root>
    </fieldset>
  {/if}

  <div class="flex min-w-0 flex-col gap-1.5">
    <Label for="{uid}-note">{kind === "other" ? "What should change?" : "Why? (optional)"}</Label>
    <Textarea
      id="{uid}-note"
      bind:value={note}
      disabled={locked}
      required={kind === "other"}
      maxlength={500}
      placeholder={kind === "other"
        ? "A wrong name, a duplicate…"
        : kind === "remove"
          ? "Not really a music act, a duplicate…"
          : kind === "genres"
            ? "They're mostly known for their jazz records…"
            : "They just sold out a stadium tour…"}
    />
  </div>

  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={locked || !ready}>
    {busy ? "Sending…" : "Send suggestion"}
  </Button>
</form>
