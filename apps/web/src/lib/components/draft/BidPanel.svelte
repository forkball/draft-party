<script lang="ts" module>
  /** How long a − or + has to be held before it starts repeating, and how fast it then steps. */
  export const HOLD_DELAY_MS = 400;
  export const HOLD_STEP_MS = 80;
</script>

<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { DraftView } from "@draft/api";
  import type { DraftActionResult } from "#lib/draft/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { bidCheck, passCheck, playersInLot } from "#lib/draft/view.ts";
  import { Button } from "../ui/button/index.ts";

  let {
    view,
    you,
    now,
    bid,
    pass,
    fold,
  }: {
    view: DraftView;
    you: string;
    /** The server's time, to tell whether the countdown has run out. */
    now: number;
    bid: (amount: number) => Promise<DraftActionResult>;
    pass: () => Promise<DraftActionResult>;
    fold: () => Promise<DraftActionResult>;
  } = $props();

  let pending = $state(false);
  let error = $state("");

  const high = $derived(view.lot?.highBid?.amount ?? 0);
  const min = $derived(high + 1);
  const budget = $derived(view.players[you]?.budget ?? 0);

  let amount = $state(untrack(() => min));
  // When someone outbids the dialled amount, it moves up to the new minimum, so
  // the button always offers a bid that can win.
  $effect.pre(() => {
    if (untrack(() => amount) < min) amount = min;
  });

  const reason = $derived(bidCheck(view, you, amount, now));

  const canPass = $derived(passCheck(view, you, "pass", now) === "ok");
  // Folding only differs from passing when someone besides the high bidder could bid after you.
  const canFold = $derived(passCheck(view, you, "fold", now) === "ok" && playersInLot(view) > 2);

  const max = $derived(Math.max(budget, min));
  const set = (value: number) => (amount = Math.min(Math.max(value, min), max));
  const nudge = (step: number) => set(amount + step);

  // Dragging the amount sideways spreads the whole range over about the dial's
  // width, but never so finely that a dollar is under 6px or so coarsely that
  // it's over 24px.
  let drag: { pointerId: number; x: number; from: number; px: number } | undefined;
  function grab(event: PointerEvent) {
    if (pending) return;
    const el = event.currentTarget as HTMLElement;
    el.setPointerCapture?.(event.pointerId);
    const px = Math.min(Math.max(el.clientWidth / (max - min + 1), 6), 24);
    drag = { pointerId: event.pointerId, x: event.clientX, from: amount, px };
  }
  function slide(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) return;
    set(drag.from + Math.round((event.clientX - drag.x) / drag.px));
  }
  function letGo() {
    drag = undefined;
  }

  const KEY_STEPS: Record<string, number> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
    PageUp: 5,
    PageDown: -5,
  };
  function onkeydown(event: KeyboardEvent) {
    if (pending) return;
    if (event.key === "Home") set(min);
    else if (event.key === "End") set(max);
    else if (event.key in KEY_STEPS) nudge(KEY_STEPS[event.key]!);
    else return;
    event.preventDefault();
  }

  // Holding − or + keeps stepping, so a big jump doesn't take a tap per dollar.
  let hold: ReturnType<typeof setTimeout> | undefined;
  function press(step: number) {
    nudge(step);
    hold = setTimeout(function repeat() {
      nudge(step);
      hold = setTimeout(repeat, HOLD_STEP_MS);
    }, HOLD_DELAY_MS);
  }
  // A pointer steps on press; a click with no pointer behind it (Enter or Space)
  // steps here instead, so a tap doesn't count twice.
  function keyed(event: MouseEvent, step: number) {
    if (event.detail === 0) nudge(step);
  }
  function release() {
    clearTimeout(hold);
  }
  onDestroy(release);

  async function send(action: () => Promise<DraftActionResult>) {
    pending = true;
    error = "";
    const result = await action();
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
    return result.ok;
  }

  async function place() {
    if (pending || reason !== "ok") return;
    const value = amount;
    await send(() => bid(value));
  }
</script>

<section aria-label="Bid" class="flex flex-col gap-3">
  <div class="flex gap-2">
    <div
      role="group"
      aria-label="Bid amount"
      class="flex h-12 flex-1 items-center rounded-md border bg-background"
    >
      <Button
        variant="ghost"
        class="h-full w-12 text-xl"
        aria-label="$1 less"
        disabled={pending || amount <= min}
        onpointerdown={() => press(-1)}
        onpointerup={release}
        onpointerleave={release}
        onclick={(e: MouseEvent) => keyed(e, -1)}>−</Button
      >
      <!-- Drag sideways or use the arrow keys. The bar under the amount shows where
           it sits between the minimum bid and everything you have. -->
      <div
        role="slider"
        tabindex={pending ? -1 : 0}
        aria-label="Your bid"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={amount}
        aria-valuetext="${amount}"
        aria-disabled={pending || undefined}
        class="relative flex h-full flex-1 cursor-ew-resize touch-none items-center justify-center rounded-sm font-mono text-lg font-bold tabular-nums outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50"
        onpointerdown={grab}
        onpointermove={slide}
        onpointerup={letGo}
        onpointercancel={letGo}
        {onkeydown}
      >
        ${amount}
        <span class="absolute inset-x-2 bottom-1.5 h-1 rounded-full bg-muted" aria-hidden="true">
          <span
            class="block h-full rounded-full bg-primary"
            style:width="{max === min ? 100 : ((amount - min) / (max - min)) * 100}%"
          ></span>
        </span>
      </div>
      <Button
        variant="ghost"
        class="h-full w-12 text-xl"
        aria-label="$1 more"
        disabled={pending || amount >= budget}
        onpointerdown={() => press(1)}
        onpointerup={release}
        onpointerleave={release}
        onclick={(e: MouseEvent) => keyed(e, 1)}>+</Button
      >
    </div>
    <Button
      size="lg"
      class="h-12 min-w-36 px-6 font-mono text-lg font-bold tabular-nums"
      disabled={pending || reason !== "ok"}
      title={reason === "ok" ? undefined : BID_REASONS[reason]}
      onclick={place}
    >
      Bid ${amount}
    </Button>
  </div>

  {#if canPass || canFold}
    <div class="grid gap-2" class:grid-cols-2={canPass && canFold}>
      {#if canPass}
        <Button variant="outline" class="h-11" disabled={pending} onclick={() => send(pass)}>
          Pass
        </Button>
      {/if}
      {#if canFold}
        <Button
          variant="outline"
          class="h-11 text-muted-foreground"
          disabled={pending}
          onclick={() => send(fold)}
        >
          Fold
        </Button>
      {/if}
    </div>
  {/if}

  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</section>
