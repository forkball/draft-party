<script lang="ts">
  import type { Decade, Genre } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { decadeLabel } from "#lib/rooms/settings.ts";
  import GenreChips from "./GenreChips.svelte";
  import { badgeVariants } from "./ui/badge/index.ts";

  // What the lineups were drafted under, so players and voters judge them against it.
  // Each is optional because an API older than the web app (a preview against production)
  // may leave it out of the results.
  let {
    genres,
    decades,
    budget,
  }: { genres?: readonly Genre[]; decades?: readonly Decade[]; budget?: number } = $props();

  const uid = $props.id();
  const chip = badgeVariants({ variant: "outline" });
</script>

{#if genres || budget !== undefined}
  <section
    class="rounded-lg border px-3 py-2.5 text-sm"
    aria-labelledby="{uid}-title"
    data-testid="draft-settings"
  >
    <!-- The same group title as the owner's settings. -->
    <h3
      id="{uid}-title"
      class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
    >
      Draft settings
    </h3>
    <dl class="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-1.5">
      {#if genres}
        <dt class="text-muted-foreground">Genres</dt>
        <dd><GenreChips selected={genres} /></dd>
      {/if}
      <!-- Only when the room picked some: most rooms draft from every decade. -->
      {#if decades && decades.length > 0}
        <dt class="text-muted-foreground">Decades</dt>
        <dd>
          <ul class="flex flex-wrap gap-1.5" aria-label="Decades" data-testid="room-decades">
            {#each decades as decade (decade)}
              <li class={chip}>{decadeLabel(decade)}</li>
            {/each}
          </ul>
        </dd>
      {/if}
      {#if budget !== undefined}
        <dt class="text-muted-foreground">Budget</dt>
        <dd>{money(budget)} per player</dd>
      {/if}
    </dl>
  </section>
{/if}
