<script lang="ts">
  import type { BallotLineup, ResultsEntry } from "@draft/api";
  import { placePoints } from "@draft/game";
  import { plural } from "#lib/format.ts";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import { SvelteSet } from "svelte/reactivity";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { move } from "#lib/voting/ballot.ts";
  import { Button } from "../ui/button/index.ts";
  import BallotRow from "./BallotRow.svelte";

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

  /** How long an open lineup takes to slide open or shut. */
  const slideMs = () => (prefersReducedMotion() ? 0 : 200);
  /**
   * How far the grabbed row ended up from the finger when the open lineups shut
   * and the page couldn't scroll far enough to keep it there: rows are matched
   * against the point on the row that was grabbed, not the finger.
   */
  let drift = 0;
  /** The open lineups are still shutting, so the rows aren't where they'll stay. */
  let settling = false;

  // Dragging uses pointer events, so it works the same with a finger, a mouse or
  // a pen. Each move swaps the lineup into whichever row the pointer is over.
  // The window follows the pointer, not the handle: moving a row in the page
  // can drop the handle's pointer capture, which would end the drag after one swap.
  function startDrag(event: PointerEvent, playerId: string) {
    if (event.button !== 0) return;
    event.preventDefault();
    dragging = playerId;
    drift = 0;
    // An open lineup makes a tall row to drag, or to drag past, so they all shut.
    if (open.size > 0) {
      open.clear();
      keepUnderFinger(playerId);
    }
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  }

  /**
   * While the open lineups slide shut, the page scrolls by however far the grabbed
   * row moves, frame by frame, so it stays under the finger instead of jumping.
   */
  function keepUnderFinger(playerId: string) {
    const top = () =>
      list?.querySelector(`[data-row="${playerId}"]`)?.getBoundingClientRect().top ?? 0;
    let last = top();
    const until = performance.now() + slideMs() + 50;
    settling = true;
    // The browser's own scroll anchoring would move the page too, and overshoot.
    const page = document.documentElement;
    page.style.overflowAnchor = "none";
    const follow = () => {
      const moved = top() - last;
      const before = window.scrollY;
      if (moved !== 0) window.scrollBy({ top: moved, behavior: "instant" });
      const scrolled = window.scrollY - before;
      drift += moved - scrolled;
      last += moved - scrolled;
      if (dragging === playerId && performance.now() < until) {
        requestAnimationFrame(follow);
      } else {
        settling = false;
        page.style.overflowAnchor = "";
      }
    };
    requestAnimationFrame(follow);
  }

  function drag(event: PointerEvent) {
    if (!dragging || !list || settling) return;
    // Where each row sits in the list, not where its slide to a new place has got
    // to: a row still sliding would otherwise be swapped with the wrong one.
    const y = event.clientY + drift - list.getBoundingClientRect().top;
    const rows = [...list.querySelectorAll<HTMLElement>(":scope > li")];
    const over = rows.findIndex(
      (row) => y >= row.offsetTop && y < row.offsetTop + row.offsetHeight,
    );
    const from = ranking.findIndex((lineup) => lineup.playerId === dragging);
    if (over !== -1 && over !== from) moveTo(from, over);
  }

  function endDrag() {
    dragging = null;
    settling = false;
    window.removeEventListener("pointermove", drag);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
  }

  // A drag the page leaves mid-way, as when the vote closes, stops listening.
  $effect(() => endDrag);
</script>

<!-- Relative, so each row's offsetTop is measured from the list. -->
<ol bind:this={list} class="relative flex flex-col gap-1.5" aria-label="Your ranking, best first">
  {#each ranking as lineup, index (lineup.playerId)}
    {@const yours = lineup.playerId === own}
    <li
      data-row={lineup.playerId}
      animate:flip={{ duration: 200 }}
      class={cn(
        "flex flex-col rounded-lg border bg-card py-1 pr-1 pl-1 transition-shadow",
        yours && "border-dashed bg-muted/60",
        dragging === lineup.playerId && "shadow-lg ring-2 ring-primary",
      )}
    >
      <BallotRow
        {lineup}
        {yours}
        artists={artistsOf(lineup.playerId)}
        points={yours ? "No points" : plural(placePoints("ranked", index, ranking.length), "pt")}
        expanded={open.has(lineup.playerId)}
        ontoggle={() => toggle(lineup.playerId)}
        panelId="{uid}-{lineup.playerId}"
        slideMs={slideMs()}
      >
        {#snippet lead()}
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
        {/snippet}
      </BallotRow>
    </li>
  {/each}
</ol>
<p id="{uid}-hint" class="sr-only">Drag to reorder, or press the up and down arrow keys.</p>
<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
