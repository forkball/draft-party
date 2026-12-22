<script lang="ts">
  import { decadeLabel, GENRE_LABELS } from "@draft/festival";
  import {
    DECADES,
    GENRES,
    MAX_PLAYERS,
    MIN_PLAYERS,
    VOTING_WINDOW_HOURS,
    type Decade,
    type Genre,
    type RoomSettings,
  } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import {
    AUDIENCE_OPTIONS,
    PLAYERS_ONLY_EARLY_END,
    TIER_ORDER_LABELS,
    VISIBILITY_LABELS,
    inPart,
    playersFor,
    type SettingsPart,
  } from "#lib/rooms/settings.ts";
  import NumberField from "../ui/NumberField.svelte";
  import { Label } from "../ui/label/index.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";
  import * as Select from "../ui/select/index.ts";
  import GroupTitle from "../ui/GroupTitle.svelte";
  import ToggleGroup from "../ui/ToggleGroup.svelte";
  import { toggled } from "#lib/toggle.ts";
  import Field from "../ui/Field.svelte";
  import Checkbox from "../ui/Checkbox.svelte";
  import { roomFilters } from "#lib/rooms/filters.svelte.ts";
  import { onMount } from "svelte";

  let {
    settings = $bindable(),
    disabled = false,
    joined = 1,
    part = "all",
    withoutDisplay = false,
    wide = false,
    filtersFirst = false,
  }: {
    settings: RoomSettings;
    disabled?: boolean;
    /** How many players are already in, so the limit can't go below it. */
    joined?: number;
    part?: SettingsPart;
    /**
     * Leaves out the shared display: the form around these fields asks about it in its own way, or
     * the room is hosted from it, so it stays on.
     */
    withoutDisplay?: boolean;
    /** Lays the sections out in two columns where there's room, as on a big screen. */
    wide?: boolean;
    /** Puts the genres and decades above everything else. */
    filtersFirst?: boolean;
  } = $props();

  const shows = (key: keyof RoomSettings) => inPart(part, key);
  // Up front, beside the player's name, the few settings read as plain fields, not sections.
  const plain = $derived(part === "upFront");

  const { budget, openTimeoutSec, bidTimeoutSec, skipsPerPlayer } = AUCTION_SETTINGS;
  const uid = $props.id();

  // Every artist's genres and decades, to count what each choice has enough artists for. Null
  // while they load. Without them, every genre is offered and no decade is.
  const artists = $derived(roomFilters.artists);
  onMount(() => void roomFilters.load());

  type Visibility = RoomSettings["visibility"];
  type TierOrder = RoomSettings["tierOrder"];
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
    settings.genres = toggled(settings.genres, genre, GENRES);
  }

  function toggleDecade(decade: Decade) {
    settings.decades = toggled(chosenDecades, decade, DECADES);
  }
</script>

<!-- A setting picked from a few labelled values, laid out in a row. -->
{#snippet choice(
  name: string,
  title: string,
  labels: Record<string, string>,
  get: () => string,
  set: (value: string) => void,
)}
  <fieldset class="min-w-0">
    <GroupTitle as="legend" id="{uid}-{name}" class="mb-3">{title}</GroupTitle>
    <RadioGroup.Root
      {disabled}
      class="flex gap-6"
      aria-labelledby="{uid}-{name}"
      bind:value={get, set}
    >
      {#each Object.entries(labels) as [value, label] (value)}
        <div class="flex items-center gap-2">
          <RadioGroup.Item {value} id="{uid}-{name}-{value}" />
          <Label for="{uid}-{name}-{value}" class="font-normal">{label}</Label>
        </div>
      {/each}
    </RadioGroup.Root>
  </fieldset>
{/snippet}

<!-- The title of a filter on the pool: up front, a plain label that says an empty choice means any. -->
{#snippet filterTitle(title: string)}
  {#if plain}
    <legend class="mb-1.5 text-sm font-medium">
      {title} <span class="font-normal text-muted-foreground">· any if none picked</span>
    </legend>
  {:else}
    <GroupTitle as="legend" class="mb-3">{title}</GroupTitle>
  {/if}
{/snippet}

<!-- Which artists the draft picks from. -->
{#snippet filters()}
  {#if shows("genres") && (artists === null || shownGenres.length > 0)}
    <fieldset class="min-w-0">
      {@render filterTitle("Genres")}
      <ToggleGroup
        values={shownGenres}
        chosen={settings.genres}
        label={(genre) => GENRE_LABELS[genre]}
        onpick={toggleGenre}
        disabled={(genre) => disabled || tooSmall(genre)}
        aria-describedby={anyTooSmall ? `${uid}-genres-size` : undefined}
      />
      {#if anyTooSmall}
        <p id="{uid}-genres-size" class="mt-3 text-sm text-muted-foreground">
          Greyed-out genres don't have enough artists for {settings.maxPlayers} players{genresNote}.
        </p>
      {/if}
    </fieldset>
  {/if}

  {#if shows("decades") && (artists === null || shownDecades.length > 0)}
    <fieldset class="min-w-0">
      {@render filterTitle("Decades")}
      <ToggleGroup
        values={shownDecades}
        chosen={chosenDecades}
        label={decadeLabel}
        onpick={toggleDecade}
        disabled={(decade) => disabled || decadeTooSmall(decade)}
        aria-describedby={anyDecadeTooSmall ? `${uid}-decades-size` : undefined}
      />
      {#if anyDecadeTooSmall}
        <p id="{uid}-decades-size" class="mt-3 text-sm text-muted-foreground">
          Greyed-out decades don't have enough artists for {settings.maxPlayers} players{decadesNote}.
        </p>
      {/if}
    </fieldset>
  {/if}
{/snippet}

<!-- Paired fields share a row at every width, so their labels stay short and their units sit inside the inputs.
     A field with no partner takes the whole row. -->
<fieldset
  class={[
    "flex min-w-0 flex-col",
    plain ? "gap-5" : "gap-6",
    // Flowing columns rather than a grid, so a short section doesn't take a tall neighbour's height.
    wide && "md:block md:columns-2 md:gap-10 md:*:mb-6 md:*:break-inside-avoid",
  ]}
  {disabled}
>
  <legend class="sr-only">Room settings</legend>

  {#if filtersFirst}{@render filters()}{/if}

  {#if shows("visibility")}
    {@render choice(
      "visibility",
      "Visibility",
      VISIBILITY_LABELS,
      () => settings.visibility,
      (v) => (settings.visibility = v as Visibility),
    )}
  {/if}

  {#if shows("maxPlayers")}
    <fieldset class="min-w-0">
      <GroupTitle as="legend" class={plain ? "sr-only" : "mb-3"}>Players</GroupTitle>
      <NumberField
        label="Max players"
        unit="players"
        min={Math.max(MIN_PLAYERS, joined)}
        max={MAX_PLAYERS}
        bind:value={settings.maxPlayers}
      />
    </fieldset>
  {/if}

  {#if !filtersFirst}{@render filters()}{/if}

  <!-- An API older than the web app (a preview against production) has no such setting, and would reject it. -->
  {#if shows("display") && settings.display !== undefined && !withoutDisplay}
    <fieldset class="min-w-0">
      <GroupTitle as="legend" class={plain ? "sr-only" : "mb-3"}>Shared display</GroupTitle>
      <Checkbox bind:checked={settings.display} aria-describedby="{uid}-display-hint">
        Show the draft on a shared screen
      </Checkbox>
      <p id="{uid}-display-hint" class="mt-1 pl-6 text-sm text-muted-foreground">
        A TV or laptop shows the auction and plays the music. Phones just bid.
      </p>
    </fieldset>
  {/if}

  <!-- An API older than the web app (a preview against production) has no such setting, and would reject it. -->
  {#if shows("tierOrder") && settings.tierOrder}
    {@render choice(
      "tier-order",
      "Running order",
      TIER_ORDER_LABELS,
      () => settings.tierOrder,
      (v) => (settings.tierOrder = v as TierOrder),
    )}
  {/if}

  {#if shows("budget")}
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
  {/if}
  {#if shows("votingAudience")}
    <fieldset class="min-w-0">
      <GroupTitle as="legend" class="mb-3">Voting</GroupTitle>
      <div class="grid grid-cols-2 gap-3">
        <Field
          id="{uid}-audience"
          label="Who can vote"
          class="min-w-0"
          labelClass="block truncate leading-normal"
        >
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
        </Field>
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
  {/if}
</fieldset>
