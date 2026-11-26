<script lang="ts">
  import type { Genre } from "@draft/api";
  import { genresLabel } from "#lib/settings.ts";

  // Lineups are judged against what the room could draft from, so the draft and the vote both say.
  let { genres }: { genres: readonly Genre[] } = $props();
</script>

<p class="text-sm text-muted-foreground" data-testid="room-genres">
  Genres: <span class="font-medium text-foreground">{genresLabel(genres)}</span>
</p>
