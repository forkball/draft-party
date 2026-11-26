<script lang="ts">
  import { GENRES, type Genre } from "@draft/api";
  import { GENRE_LABELS } from "#lib/settings.ts";
  import { cn } from "#lib/utils.ts";
  import { Button, buttonVariants } from "./ui/button/index.ts";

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

  // Read-only chips look like the picked buttons, but aren't controls.
  const chip = (variant: "default" | "outline") =>
    cn(buttonVariants({ variant, size: "sm" }), "pointer-events-none");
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
  <ul class="flex flex-wrap gap-2" aria-label="Genres" data-testid="room-genres">
    {#each shown as genre (genre)}
      <li class={chip("default")}>{GENRE_LABELS[genre]}</li>
    {:else}
      <li class={chip("outline")}>Any genre</li>
    {/each}
  </ul>
{/if}
