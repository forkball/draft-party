<script lang="ts">
  import { decadeLabel, GENRE_LABELS } from "@draft/festival";
  import type { Decade, Genre } from "@draft/api";
  import { tick } from "svelte";
  import { firstLabels } from "#lib/rooms/settings.ts";
  import ChipList from "../ui/ChipList.svelte";

  // A draft card's decades and genres as pills: up to two, and a count of the rest. A history
  // from an API older than the web app (a preview against production) has no decades.
  let { genres, decades = [] }: { genres: readonly Genre[]; decades?: readonly Decade[] } =
    $props();

  const MAX = 2;
  // Only the last pill standing is left cut short: before that, a pill that doesn't fit joins the count.
  let max = $state(MAX);
  let list: HTMLUListElement | undefined = $state();
  const labels = $derived([...decades.map(decadeLabel), ...genres.map((g) => GENRE_LABELS[g])]);
  const shown = $derived(firstLabels(labels, max));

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
    void labels;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => void fit());
    observer.observe(list.parentElement ?? list);
    return () => observer.disconnect();
  });
</script>

<ChipList
  bind:ref={list}
  shrink
  labels={shown.shown}
  more={shown.more}
  empty="Any genre"
  aria-label="Genres and decades"
  title={labels.length > 0 ? labels.join(", ") : "Any genre"}
/>
