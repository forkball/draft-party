<script lang="ts">
  import { GENRES, type Genre } from "@draft/api";
  import { GENRE_LABELS } from "#lib/rooms/settings.ts";
  import { badgeVariants } from "./ui/badge/index.ts";

  // The room's genres as small outline badges: quieter than the owner's buttons, and unlike the tier badges.
  let { selected }: { selected: readonly Genre[] } = $props();

  const chip = badgeVariants({ variant: "outline" });
  const shown = $derived(GENRES.filter((g) => selected.includes(g)));
</script>

<ul class="flex flex-wrap gap-1.5" aria-label="Genres" data-testid="room-genres">
  {#each shown as genre (genre)}
    <li class={chip}>{GENRE_LABELS[genre]}</li>
  {:else}
    <li class={chip}>Any genre</li>
  {/each}
</ul>
