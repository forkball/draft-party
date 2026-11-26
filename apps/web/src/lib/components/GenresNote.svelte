<script lang="ts">
  import type { Genre } from "@draft/api";
  import GenreChips from "./GenreChips.svelte";

  // Lineups are judged against what the room could draft from, so the draft and the vote both say.
  // Optional because an API older than the web app (a preview against production) leaves it out.
  let { genres }: { genres: readonly Genre[] | undefined } = $props();
</script>

{#if genres}
  <div class="flex flex-wrap items-center gap-1.5">
    <!-- The list is labelled "Genres" for screen readers already. -->
    <span class="text-xs text-muted-foreground" aria-hidden="true">Genres</span>
    <GenreChips selected={genres} />
  </div>
{/if}
