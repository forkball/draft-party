<script lang="ts">
  import type { Genre } from "@draft/api";
  import GenreChips from "./GenreChips.svelte";

  // What the lineups were drafted under, so players and voters judge them against it.
  // Each is optional because an API older than the web app (a preview against production)
  // may leave it out of the results.
  let { genres, budget }: { genres?: readonly Genre[]; budget?: number } = $props();

  const uid = $props.id();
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
      {#if budget !== undefined}
        <dt class="text-muted-foreground">Budget</dt>
        <dd>${budget} per player</dd>
      {/if}
    </dl>
  </section>
{/if}
