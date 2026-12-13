<script lang="ts">
  import type { BallotLineup } from "@draft/api";
  import { plural } from "#lib/format.ts";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { move, pointsFor } from "#lib/voting/ballot.ts";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";

  let {
    ranking = $bindable(),
    lineupCount,
  }: {
    /** The lineups in ranked order, best first. Reordering updates it. */
    ranking: BallotLineup[];
    /** Every lineup in the room, your own included: it sets what each place is worth. */
    lineupCount: number;
  } = $props();

  const uid = $props.id();
  let list: HTMLOListElement | undefined = $state();
  /** The lineup being dragged, and a message for screen readers after each move. */
  let dragging = $state<string | null>(null);
  let announcement = $state("");

  function moveTo(from: number, to: number) {
    if (to < 0 || to >= ranking.length || to === from) return;
    ranking = move(ranking, from, to);
    const moved = ranking[to]!;
    announcement = `${moved.displayName} is now number ${to + 1} of ${ranking.length}`;
  }

  // Dragging uses pointer events, so it works the same with a finger, a mouse or
  // a pen. Each move swaps the lineup into whichever row the pointer is over.
  function startDrag(event: PointerEvent, playerId: string) {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragging = playerId;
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
  }
</script>

<ol bind:this={list} class="flex flex-col gap-2" aria-label="Your ranking, best first">
  {#each ranking as lineup, index (lineup.playerId)}
    {@const points = pointsFor(index, lineupCount)}
    <li
      animate:flip={{ duration: 200 }}
      class={cn(
        "flex items-center gap-2 rounded-lg border bg-card p-2 transition-shadow",
        dragging === lineup.playerId && "shadow-lg ring-2 ring-primary",
      )}
    >
      <!-- The handle drags with a finger or a mouse, and moves with the arrow keys once focused.
           touch-none stops the page from scrolling while a finger drags it. -->
      <button
        type="button"
        class="flex size-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
        aria-label="{lineup.displayName}, number {index + 1}"
        aria-describedby="{uid}-hint"
        data-handle={lineup.playerId}
        onpointerdown={(event) => startDrag(event, lineup.playerId)}
        onpointermove={drag}
        onpointerup={endDrag}
        onpointercancel={endDrag}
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
      </button>
      <span class="w-6 shrink-0 text-center font-mono font-semibold tabular-nums">{index + 1}</span>
      <PlayerSwatch color={lineup.color} />
      <span class="flex-1 font-medium [overflow-wrap:anywhere]">{lineup.displayName}</span>
      <span class="shrink-0 text-xs text-muted-foreground tabular-nums">
        {plural(points, "pt")}
      </span>
    </li>
  {/each}
</ol>
<p id="{uid}-hint" class="sr-only">Drag to reorder, or press the up and down arrow keys.</p>
<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
