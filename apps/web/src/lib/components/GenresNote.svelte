<script lang="ts">
  import type { Genre } from "@draft/api";
  import { genresLabel } from "#lib/settings.ts";

  // Lineups are judged against what the room could draft from, so the draft and the vote both say.
  // Optional because an API older than the web app (a preview against production) leaves it out.
  let { genres }: { genres: readonly Genre[] | undefined } = $props();
</script>

{#if genres}
  <p class="text-sm text-muted-foreground" data-testid="room-genres">
    Genres: <span class="font-medium text-foreground">{genresLabel(genres)}</span>
  </p>
{/if}
