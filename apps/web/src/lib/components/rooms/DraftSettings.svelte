<script lang="ts">
  import { decadeLabel, GENRE_LABELS } from "@draft/festival";
  import { GENRES, type Decade, type Genre } from "@draft/api";
  import { money } from "#lib/format.ts";
  import GroupTitle from "../ui/GroupTitle.svelte";
  import ChipList from "../ui/ChipList.svelte";

  // What the lineups were drafted under, so players and voters judge them against it.
  // Each is optional because an API older than the web app (a preview against production)
  // may leave it out of the results.
  let {
    genres,
    decades,
    budget,
  }: { genres?: readonly Genre[]; decades?: readonly Decade[]; budget?: number } = $props();

  const uid = $props.id();
</script>

{#if genres || budget !== undefined}
  <section
    class="rounded-lg border px-3 py-2.5 text-sm"
    aria-labelledby="{uid}-title"
    data-testid="draft-settings"
  >
    <GroupTitle id="{uid}-title" class="mb-2">Draft settings</GroupTitle>
    <dl class="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-1.5">
      {#if genres}
        <dt class="text-muted-foreground">Genres</dt>
        <dd>
          <ChipList
            labels={GENRES.filter((g) => genres.includes(g)).map((g) => GENRE_LABELS[g])}
            empty="Any genre"
            aria-label="Genres"
            data-testid="room-genres"
          />
        </dd>
      {/if}
      <!-- Only when the room picked some: most rooms draft from every decade. -->
      {#if decades && decades.length > 0}
        <dt class="text-muted-foreground">Decades</dt>
        <dd>
          <ChipList
            labels={decades.map(decadeLabel)}
            aria-label="Decades"
            data-testid="room-decades"
          />
        </dd>
      {/if}
      {#if budget !== undefined}
        <dt class="text-muted-foreground">Budget</dt>
        <dd>{money(budget)} per player</dd>
      {/if}
    </dl>
  </section>
{/if}
