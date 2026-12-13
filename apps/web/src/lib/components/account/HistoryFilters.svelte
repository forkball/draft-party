<script lang="ts">
  import { decadeLabel, GENRE_LABELS } from "@draft/festival";
  import type { Decade, Genre } from "@draft/api";
  import { tick } from "svelte";
  import { firstLabels } from "#lib/rooms/settings.ts";
  import { badgeVariants } from "../ui/badge/index.ts";

  // A draft card's decades and genres as pills: up to two, and a count of the rest. A history
  // from an API older than the web app (a preview against production) has no decades.
  let { genres, decades = [] }: { genres: readonly Genre[]; decades?: readonly Decade[] } =
    $props();

  const MAX = 2;
  // The same outline pills as the room's genres elsewhere. They may shrink, but only the
  // last one standing is left cut short: before that, a pill that doesn't fit joins the count.
  const pill = badgeVariants({ variant: "outline", class: "min-w-0 shrink text-muted-foreground" });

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

<ul
  bind:this={list}
  class="flex min-w-0 gap-1"
  aria-label="Genres and decades"
  title={labels.length > 0 ? labels.join(", ") : "Any genre"}
>
  {#each shown.shown as label (label)}
    <li class={pill}><span class="truncate" data-label>{label}</span></li>
  {:else}
    <li class={pill}><span class="truncate" data-label>Any genre</span></li>
  {/each}
  {#if shown.more > 0}
    <li class={[pill, "shrink-0"]}>+{shown.more}</li>
  {/if}
</ul>
