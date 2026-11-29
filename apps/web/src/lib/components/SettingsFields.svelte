<script lang="ts">
  import { GENRES, MAX_PLAYERS, MIN_PLAYERS, type Genre, type RoomSettings } from "@draft/api";
  import { AUCTION_SETTINGS } from "@draft/game";
  import {
    ALL_ROOM_GENRES,
    AUDIENCE_OPTIONS,
    GENRE_LABELS,
    VISIBILITY_LABELS,
    type RoomGenre,
  } from "#lib/rooms/settings.ts";
  import NumberField from "./NumberField.svelte";
  import { Button } from "./ui/button/index.ts";
  import { Label } from "./ui/label/index.ts";
  import * as RadioGroup from "./ui/radio-group/index.ts";
  import * as Select from "./ui/select/index.ts";

  let {
    settings = $bindable(),
    disabled = false,
    joined = 1,
    genres = ALL_ROOM_GENRES,
  }: {
    settings: RoomSettings;
    disabled?: boolean;
    /** How many players are already in, so the limit can't go below it. */
    joined?: number;
    /** The genres a room can pick, or null while they load. */
    genres?: readonly RoomGenre[] | null;
  } = $props();

  const { budget, openTimeoutSec, bidTimeoutSec, skipsPerPlayer } = AUCTION_SETTINGS;
  const uid = $props.id();

  type Visibility = RoomSettings["visibility"];
  type Audience = RoomSettings["votingAudience"];

  const groupTitle = "mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase";

  const genreMaxPlayers = $derived(new Map(genres?.map((g) => [g.genre, g.maxPlayers])));

  // A genre the room already has stays, even if it can't be picked now, so it can be cleared.
  const shownGenres = $derived(
    genres === null
      ? []
      : GENRES.filter((g) => genreMaxPlayers.has(g) || settings.genres.includes(g)),
  );

  // Too few artists for this many players on its own. Picked together with a bigger genre,
  // it could still work, but offering only these keeps every choice startable.
  const tooSmall = (genre: Genre) =>
    !settings.genres.includes(genre) && (genreMaxPlayers.get(genre) ?? 0) < settings.maxPlayers;
  const anyTooSmall = $derived(shownGenres.some(tooSmall));

  // In GENRES order, as the API keeps them, so a save after toggling back sends nothing.
  function toggleGenre(genre: Genre) {
    const on = settings.genres.includes(genre);
    settings.genres = GENRES.filter((g) => (g === genre ? !on : settings.genres.includes(g)));
  }
</script>

<!-- Paired fields share a row at every width, so their labels stay short and their units sit inside the inputs.
     A field with no partner takes the whole row. -->
<fieldset class="flex min-w-0 flex-col gap-6" {disabled}>
  <legend class="sr-only">Room settings</legend>

  <fieldset class="min-w-0">
    <legend id="{uid}-visibility" class={groupTitle}>Visibility</legend>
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
    <legend class={groupTitle}>Players</legend>
    <NumberField
      label="Max players"
      unit="players"
      min={Math.max(MIN_PLAYERS, joined)}
      max={MAX_PLAYERS}
      bind:value={settings.maxPlayers}
    />
  </fieldset>

  {#if genres === null || shownGenres.length > 0}
    <fieldset class="min-w-0">
      <legend class={groupTitle}>Genres</legend>
      {#if settings.genres.length > 0}
        <p id="{uid}-genres-hint" class="mb-3 text-sm text-muted-foreground">
          Artists in any of these. Tiers are ranked within them.
        </p>
      {/if}
      <div
        class="flex flex-wrap gap-2"
        role="group"
        aria-describedby={[
          settings.genres.length > 0 && `${uid}-genres-hint`,
          anyTooSmall && `${uid}-genres-size`,
        ]
          .filter(Boolean)
          .join(" ") || undefined}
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
          Greyed-out genres don't have enough artists for {settings.maxPlayers} players.
        </p>
      {/if}
    </fieldset>
  {/if}

  <fieldset class="flex min-w-0 flex-col gap-4">
    <legend class={groupTitle}>Auction</legend>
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
    <legend class={groupTitle}>Voting</legend>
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
        min={1}
        max={168}
        bind:value={settings.votingWindowHours}
      />
    </div>
  </fieldset>
</fieldset>
