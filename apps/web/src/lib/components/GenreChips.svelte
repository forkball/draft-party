<script lang="ts">
  import { GENRES, type Genre } from "@draft/api";
  import { GENRE_LABELS } from "#lib/settings.ts";
  import { badgeVariants } from "./ui/badge/index.ts";
  import { Button } from "./ui/button/index.ts";

  // The owner's genre picker, and the same chips read-only wherever players see the room's genres.
  let {
    selected,
    options,
    ontoggle,
    disabled = false,
    describedby,
  }: {
    /** The room's genres. */
    selected: readonly Genre[];
    /** With `ontoggle`, the genres to offer; read-only shows just `selected`. */
    options?: readonly Genre[];
    /** Makes the chips buttons that pick and unpick genres. */
    ontoggle?: (genre: Genre) => void;
    disabled?: boolean;
    describedby?: string;
  } = $props();

  // Read-only, they're small outline badges: quieter than buttons, and unlike the tier badges.
  const chip = badgeVariants({ variant: "outline" });
  const shown = $derived(GENRES.filter((g) => selected.includes(g)));
</script>

{#if ontoggle}
  <div class="flex flex-wrap gap-2" role="group" aria-describedby={describedby}>
    {#each options ?? GENRES as genre (genre)}
      {@const on = selected.includes(genre)}
      <Button
        type="button"
        size="sm"
        variant={on ? "default" : "outline"}
        aria-pressed={on}
        {disabled}
        onclick={() => ontoggle(genre)}
      >
        {GENRE_LABELS[genre]}
      </Button>
    {/each}
  </div>
{:else}
  <ul class="flex flex-wrap gap-1.5" aria-label="Genres" data-testid="room-genres">
    {#each shown as genre (genre)}
      <li class={chip}>{GENRE_LABELS[genre]}</li>
    {:else}
      <li class={chip}>Any genre</li>
    {/each}
  </ul>
{/if}
