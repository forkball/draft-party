<script lang="ts">
  import type { Genre } from "@draft/api";
  import { tick } from "svelte";
  import { GENRE_LABELS, firstGenres, genresLabel } from "#lib/rooms/settings.ts";
  import { badgeVariants } from "../ui/badge/index.ts";

  // A draft card's genres as pills: up to two, and a count of the rest.
  let { genres }: { genres: readonly Genre[] } = $props();

  const MAX = 2;
  // The same outline pills as the room's genres elsewhere. They may shrink, but only the
  // last one standing is left cut short: before that, a pill that doesn't fit joins the count.
  const pill = badgeVariants({ variant: "outline", class: "min-w-0 shrink text-muted-foreground" });

  let max = $state(MAX);
  let list: HTMLUListElement | undefined = $state();
  const shown = $derived(firstGenres(genres, max));

  const cut = () =>
    [...(list?.querySelectorAll<HTMLElement>("[data-label]") ?? [])].some(
      (label) => label.scrollWidth > label.clientWidth,
    );

  async function fit() {
    max = MAX;
    await tick();
    while (max > 1 && cut()) {
      max -= 1;
      await tick();
    }
  }

  $effect(() => {
    void genres;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => void fit());
    observer.observe(list.parentElement ?? list);
    return () => observer.disconnect();
  });
</script>

<ul bind:this={list} class="flex min-w-0 gap-1" aria-label="Genres" title={genresLabel(genres)}>
  {#each shown.shown as genre (genre)}
    <li class={pill}><span class="truncate" data-label>{GENRE_LABELS[genre]}</span></li>
  {:else}
    <li class={pill}><span class="truncate" data-label>Any genre</span></li>
  {/each}
  {#if shown.more > 0}
    <li class={[pill, "shrink-0"]}>+{shown.more}</li>
  {/if}
</ul>
