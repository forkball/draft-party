<script lang="ts">
  import { decadeLabel, GENRE_LABELS } from "@draft/festival";
  import {
    DECADES,
    GENRES,
    MAX_PLAYERS,
    MIN_PLAYERS,
    VOTING_WINDOW_HOURS,
    type Decade,
    type FilterArtist,
    type Genre,
    type RoomSettings,
  } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import {
    AUDIENCE_OPTIONS,
    PLAYERS_ONLY_EARLY_END,
    VISIBILITY_LABELS,
    playersFor,
  } from "#lib/rooms/settings.ts";
  import NumberField from "../ui/NumberField.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Label } from "../ui/label/index.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";
  import * as Select from "../ui/select/index.ts";
  import GroupTitle from "../ui/GroupTitle.svelte";

  let {
    settings = $bindable(),
    disabled = false,
    joined = 1,
    artists,
  }: {
    settings: RoomSettings;
    disabled?: boolean;
    /** How many players are already in, so the limit can't go below it. */
    joined?: number;
    /**
     * Every artist's genres and decades, to count what each choice has enough artists for. Null
     * while they load. Without them, every genre is offered and no decade is.
     */
    artists?: readonly FilterArtist[] | null;
  } = $props();

  const { budget, openTimeoutSec, bidTimeoutSec, skipsPerPlayer } = AUCTION_SETTINGS;
  const uid = $props.id();

  type Visibility = RoomSettings["visibility"];
  type Audience = RoomSettings["votingAudience"];

  // An API older than the web app (a preview against production) sends no decades.
  const chosenDecades = $derived<readonly Decade[]>(settings.decades ?? []);

  // Offered: the genres with enough artists for 2 players on their own. One the room already
  // has stays, even if it can't be picked now, so it can be cleared.
  const shownGenres = $derived(
    artists === null
      ? []
      : GENRES.filter(
          (g) =>
            !artists || settings.genres.includes(g) || playersFor(artists, [g], []) >= MIN_PLAYERS,
        ),
  );
  const shownDecades = $derived(
    artists === null
      ? []
      : DECADES.filter(
          (d) =>
            chosenDecades.includes(d) || (!!artists && playersFor(artists, [], [d]) >= MIN_PLAYERS),
        ),
  );

  // Too few artists for this many players with the room's decades. Picked together with a
  // bigger genre, it could still work, but offering only what works on its own keeps every
  // choice startable.
  const tooSmall = (genre: Genre) =>
    !!artists &&
    !settings.genres.includes(genre) &&
    playersFor(artists, [genre], chosenDecades) < settings.maxPlayers;
  const anyTooSmall = $derived(shownGenres.some(tooSmall));

  // The same for a decade, with the room's genres.
  const decadeTooSmall = (decade: Decade) =>
    !!artists &&
    !chosenDecades.includes(decade) &&
    playersFor(artists, settings.genres, [decade]) < settings.maxPlayers;
  const anyDecadeTooSmall = $derived(shownDecades.some(decadeTooSmall));

  const genresNote = $derived(chosenDecades.length > 0 ? " in these decades" : "");
  const decadesNote = $derived(settings.genres.length > 0 ? " in these genres" : "");

  // In GENRES order, as the API keeps them, so a save after toggling back sends nothing.
  function toggleGenre(genre: Genre) {
    const on = settings.genres.includes(genre);
    settings.genres = GENRES.filter((g) => (g === genre ? !on : settings.genres.includes(g)));
  }

  function toggleDecade(decade: Decade) {
    const on = chosenDecades.includes(decade);
    settings.decades = DECADES.filter((d) => (d === decade ? !on : chosenDecades.includes(d)));
  }
</script>

<!-- Paired fields share a row at every width, so their labels stay short and their units sit inside the inputs.
     A field with no partner takes the whole row. -->
<fieldset class="flex min-w-0 flex-col gap-6" {disabled}>
  <legend class="sr-only">Room settings</legend>

  <fieldset class="min-w-0">
    <GroupTitle as="legend" id="{uid}-visibility" class="mb-3">Visibility</GroupTitle>
    <RadioGroup.Root
      {disabled}
      class="flex gap-6"
      aria-labelledby="{uid}-visibility"
      bind:value={() => settings.visibility, (v) => (settings.visibility = v as Visibility)}
    >
      {#each Object.entries(VISIBILITY_LABELS) as [value, label] (value)}
        <div class="flex items-center gap-2">
          <RadioGroup.Item {value} id="{uid}-{value}" />
          <Label for="{uid}-{value}" class="font-normal">{label}</Label>
        </div>
      {/each}
    </RadioGroup.Root>
  </fieldset>

  <fieldset class="min-w-0">
    <GroupTitle as="legend" class="mb-3">Players</GroupTitle>
    <NumberField
      label="Max players"
      unit="players"
      min={Math.max(MIN_PLAYERS, joined)}
      max={MAX_PLAYERS}
      bind:value={settings.maxPlayers}
    />
  </fieldset>

  {#if artists === null || shownGenres.length > 0}
    <fieldset class="min-w-0">
      <GroupTitle as="legend" class="mb-3">Genres</GroupTitle>
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-describedby={anyTooSmall ? `${uid}-genres-size` : undefined}
      >
        {#each shownGenres as genre (genre)}
          {@const on = settings.genres.includes(genre)}
          <Button
            type="button"
            size="sm"
            variant={on ? "default" : "outline"}
            aria-pressed={on}
            disabled={disabled || tooSmall(genre)}
            onclick={() => toggleGenre(genre)}
          >
            {GENRE_LABELS[genre]}
          </Button>
        {/each}
      </div>
      {#if anyTooSmall}
        <p id="{uid}-genres-size" class="mt-3 text-sm text-muted-foreground">
          Greyed-out genres don't have enough artists for {settings.maxPlayers} players{genresNote}.
        </p>
      {/if}
    </fieldset>
  {/if}

  {#if artists === null || shownDecades.length > 0}
    <fieldset class="min-w-0">
      <GroupTitle as="legend" class="mb-3">Decades</GroupTitle>
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-describedby={anyDecadeTooSmall ? `${uid}-decades-size` : undefined}
      >
        {#each shownDecades as decade (decade)}
          {@const on = chosenDecades.includes(decade)}
          <Button
            type="button"
            size="sm"
            variant={on ? "default" : "outline"}
            aria-pressed={on}
            disabled={disabled || decadeTooSmall(decade)}
            onclick={() => toggleDecade(decade)}
          >
            {decadeLabel(decade)}
          </Button>
        {/each}
      </div>
      {#if anyDecadeTooSmall}
        <p id="{uid}-decades-size" class="mt-3 text-sm text-muted-foreground">
          Greyed-out decades don't have enough artists for {settings.maxPlayers} players{decadesNote}.
        </p>
      {/if}
    </fieldset>
  {/if}

  <fieldset class="flex min-w-0 flex-col gap-4">
    <GroupTitle as="legend" class="mb-3">Auction</GroupTitle>
    <div class="grid grid-cols-2 gap-3">
      <NumberField
        label="Budget per player"
        unit="$"
        unitBefore
        min={budget.min}
        max={budget.max}
        bind:value={settings.budget}
      />
      <NumberField
        label="Skips per player"
        unit="skips"
        unitOne="skip"
        min={skipsPerPlayer.min}
        max={skipsPerPlayer.max}
        bind:value={settings.skipsPerPlayer}
      />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <NumberField
        label="Opening offer"
        unit="sec"
        min={openTimeoutSec.min}
        max={openTimeoutSec.max}
        bind:value={settings.openTimeoutSec}
      />
      <NumberField
        label="Bid countdown"
        unit="sec"
        min={bidTimeoutSec.min}
        max={bidTimeoutSec.max}
        bind:value={settings.bidTimeoutSec}
      />
    </div>
  </fieldset>

  <fieldset class="min-w-0">
    <GroupTitle as="legend" class="mb-3">Voting</GroupTitle>
    <div class="grid grid-cols-2 gap-3">
      <div class="flex min-w-0 flex-col gap-1.5">
        <Label for="{uid}-audience" class="block truncate leading-normal">Who can vote</Label>
        <Select.Root
          type="single"
          {disabled}
          bind:value={
            () => settings.votingAudience, (v) => (settings.votingAudience = v as Audience)
          }
        >
          <Select.Trigger id="{uid}-audience" class="w-full data-[size=default]:h-10">
            {AUDIENCE_OPTIONS[settings.votingAudience]}
          </Select.Trigger>
          <Select.Content>
            {#each Object.entries(AUDIENCE_OPTIONS) as [value, label] (value)}
              <Select.Item {value} {label} />
            {/each}
          </Select.Content>
        </Select.Root>
      </div>
      <NumberField
        label="Voting window"
        unit="hours"
        unitOne="hour"
        min={VOTING_WINDOW_HOURS.min}
        max={VOTING_WINDOW_HOURS.max}
        bind:value={settings.votingWindowHours}
      />
    </div>
    {#if settings.votingAudience === "players"}
      <p class="mt-2 text-sm text-muted-foreground">{PLAYERS_ONLY_EARLY_END}</p>
    {/if}
  </fieldset>
</fieldset>
