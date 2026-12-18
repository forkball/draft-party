<script lang="ts">
  import type { BallotLineup, ResultsEntry } from "@draft/api";
  import { plural } from "#lib/format.ts";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import { SvelteSet } from "svelte/reactivity";
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { move, pointsFor } from "#lib/voting/ballot.ts";
  import LineupArtists from "../lineups/LineupArtists.svelte";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import { Button } from "../ui/button/index.ts";

  let {
    ranking = $bindable(),
    own = null,
    artistsOf = () => [],
  }: {
    /** The lineups in ranked order, best first, yours included. Reordering updates it. */
    ranking: BallotLineup[];
    /** Your own lineup, whose place scores nothing. */
    own?: string | null;
    /** A lineup's artists, as billed, so it can be judged right on the ballot. */
    artistsOf?: (playerId: string) => ResultsEntry[];
  } = $props();

  const uid = $props.id();
  let list: HTMLOListElement | undefined = $state();
  /** The lineup being dragged, and a message for screen readers after each move. */
  let dragging = $state<string | null>(null);
  let announcement = $state("");
  /** The lineups opened to show their artists in full. */
  const open = new SvelteSet<string>();

  function toggle(playerId: string) {
    if (open.has(playerId)) open.delete(playerId);
    else open.add(playerId);
  }

  function moveTo(from: number, to: number) {
    if (to < 0 || to >= ranking.length || to === from) return;
    ranking = move(ranking, from, to);
    const moved = ranking[to]!;
    const who = moved.playerId === own ? `${moved.displayName} (you)` : moved.displayName;
    announcement = `${who} is now number ${to + 1} of ${ranking.length}`;
  }

  // Dragging uses pointer events, so it works the same with a finger, a mouse or
  // a pen. Each move swaps the lineup into whichever row the pointer is over.
  // The window follows the pointer, not the handle: moving a row in the page
  // can drop the handle's pointer capture, which would end the drag after one swap.
  function startDrag(event: PointerEvent, playerId: string) {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = playerId;
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  }

  function drag(event: PointerEvent) {
    if (!dragging || !list) return;
    const rows = [...list.querySelectorAll<HTMLElement>(":scope > li")];
    const over = rows.findIndex((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return event.clientY >= top && event.clientY < bottom;
    });
    const from = ranking.findIndex((lineup) => lineup.playerId === dragging);
    if (over !== -1 && over !== from) moveTo(from, over);
  }

  function endDrag() {
    dragging = null;
    window.removeEventListener("pointermove", drag);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
  }

  // A drag the page leaves mid-way, as when the vote closes, stops listening.
  $effect(() => endDrag);
</script>

{#snippet summary(lineup: BallotLineup, index: number, yours: boolean, artists: ResultsEntry[])}
  <span class="flex min-w-0 flex-1 flex-col">
    <span class="flex items-center gap-2 text-base font-medium">
      <PlayerSwatch color={lineup.color} />
      <span class="[overflow-wrap:anywhere]">{lineup.displayName}</span>
      {#if yours}<Badge variant="outline">You</Badge>{/if}
    </span>
    {#if artists.length > 0}
      <span class="truncate text-xs text-muted-foreground">
        {artists.map((entry) => entry.name).join(" · ")}
      </span>
    {/if}
  </span>
  <span class="shrink-0 text-xs text-muted-foreground tabular-nums">
    {yours ? "No points" : plural(pointsFor(index, ranking.length), "pt")}
  </span>
{/snippet}

<ol bind:this={list} class="flex flex-col gap-1.5" aria-label="Your ranking, best first">
  {#each ranking as lineup, index (lineup.playerId)}
    {@const yours = lineup.playerId === own}
    {@const artists = artistsOf(lineup.playerId)}
    {@const expanded = open.has(lineup.playerId)}
    <li
      animate:flip={{ duration: 200 }}
      class={cn(
        "flex flex-col rounded-lg border bg-card py-1 pr-1 pl-1 transition-shadow",
        yours && "border-dashed bg-muted/60",
        dragging === lineup.playerId && "shadow-lg ring-2 ring-primary",
      )}
    >
      <div class="flex items-center gap-1.5">
        <!-- The handle drags with a finger or a mouse, and moves with the arrow keys once focused.
             touch-none stops the page from scrolling while a finger drags it. -->
        <Button
          variant="ghost"
          size="icon"
          class="size-9 shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-label="{lineup.displayName}{yours ? ' (you)' : ''}, number {index + 1}"
          aria-describedby="{uid}-hint"
          data-handle={lineup.playerId}
          onpointerdown={(event) => startDrag(event, lineup.playerId)}
          onkeydown={(event) => {
            const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
            if (step === undefined) return;
            event.preventDefault();
            moveTo(index, index + step);
            // The row moved in the DOM, so keep the focus on its handle for the next key.
            void tick().then(() =>
              list?.querySelector<HTMLElement>(`[data-handle="${lineup.playerId}"]`)?.focus(),
            );
          }}
        >
          <GripVerticalIcon class="size-5" />
        </Button>
        <span class="w-5 shrink-0 text-center font-mono font-semibold tabular-nums">
          {index + 1}
        </span>
        {#if artists.length > 0}
          <!-- The rest of the row opens the lineup, so the artists can be judged in full. -->
          <Button
            variant="ghost"
            class="h-auto min-w-0 flex-1 justify-start gap-2 py-1 pr-2 pl-1 text-left font-normal whitespace-normal"
            aria-expanded={expanded}
            aria-controls="{uid}-{lineup.playerId}"
            onclick={() => toggle(lineup.playerId)}
          >
            {@render summary(lineup, index, yours, expanded ? [] : artists)}
            <ChevronDownIcon
              class={cn("text-muted-foreground transition-transform", expanded && "rotate-180")}
            />
          </Button>
        {:else}
          <span class="flex min-w-0 flex-1 items-center gap-2 py-1 pr-2 pl-1">
            {@render summary(lineup, index, yours, [])}
          </span>
        {/if}
      </div>
      {#if expanded}
        <div id="{uid}-{lineup.playerId}" class="px-3 pt-2 pb-2">
          <LineupArtists lineup={artists} label="{lineup.displayName}'s artists" />
        </div>
      {/if}
    </li>
  {/each}
</ol>
<p id="{uid}-hint" class="sr-only">Drag to reorder, or press the up and down arrow keys.</p>
<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
