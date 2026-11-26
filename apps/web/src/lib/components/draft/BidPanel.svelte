<script lang="ts">
  import { untrack } from "svelte";
  import type { DraftView } from "@draft/api";
  import type { DraftActionResult } from "#lib/draft/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { bidCheck, passCheck } from "#lib/draft/view.ts";
  import { Button } from "../ui/button/index.ts";

  let {
    view,
    you,
    now,
    bid,
    pass,
  }: {
    view: DraftView;
    you: string;
    /** The server's time, to tell whether the countdown has run out. */
    now: number;
    bid: (amount: number) => Promise<DraftActionResult>;
    pass: () => Promise<DraftActionResult>;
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
  const left = $derived(`$${budget - amount} left`);
  // The amount only ever lands on bids that could be made, so a rejection means
  // there's no bid to make right now. The control then says why instead of
  // showing an amount, which would read like an offer. Short, to fit on one line
  // beside what you have; the Bid button's tooltip has the full reason.
  const status = $derived.by(() => {
    switch (reason) {
      case "ok":
        return null;
      case "already_high_bidder":
        return "You're winning";
      case "passed":
        return "You passed";
      case "over_budget":
        return `Can't beat $${high}`;
      case "lot_closed":
        return "Bidding's over";
      default:
        return BID_REASONS[reason].replace(/\.$/, "");
    }
  });

  const passReason = $derived(passCheck(view, you, now));

  const max = $derived(Math.max(budget, min));
  // Where the amount sits on the track, as a percentage from the lowest bid that
  // wins to everything you have.
  const position = $derived(max === min ? 100 : ((amount - min) / (max - min)) * 100);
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
    <!-- One control: what you'd offer, what you'd have left, and the button that
         sends it. Drag the amount sideways or use the arrow keys; the bar shows
         where it sits between the lowest bid that wins and everything you have. -->
    <div class="flex h-14 flex-1 overflow-hidden rounded-md border bg-background">
      {#if status}
        <div class="flex flex-1 items-center justify-between gap-2 px-3" data-testid="bid-status">
          <span class="truncate text-base font-semibold">{status}</span>
          <span
            class="shrink-0 text-sm text-muted-foreground tabular-nums"
            data-testid="left-after-bid">${budget} left</span
          >
        </div>
      {:else}
        <div
          role="slider"
          tabindex={pending ? -1 : 0}
          aria-label="Your bid"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={amount}
          aria-valuetext="${amount}, {left}"
          aria-disabled={pending || undefined}
          class="relative flex flex-1 cursor-ew-resize touch-none items-center justify-between gap-2 px-3 pb-2.5 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          onpointerdown={grab}
          onpointermove={slide}
          onpointerup={letGo}
          onpointercancel={letGo}
          {onkeydown}
        >
          <span class="font-mono text-xl font-bold tabular-nums">${amount}</span>
          <span class="text-sm text-muted-foreground tabular-nums" data-testid="left-after-bid"
            >{left}</span
          >
          <span class="absolute inset-x-3 bottom-2.5 h-1 rounded-full bg-muted" aria-hidden="true">
            <span class="block h-full rounded-full bg-primary" style:width="{position}%"></span>
            <span
              class="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-primary bg-background shadow-sm"
              style:left="{position}%"
            ></span>
          </span>
        </div>
      {/if}
      <Button
        class="h-full rounded-none px-6 text-base"
        aria-label={status ? "Bid" : `Bid $${amount}`}
        disabled={pending || reason !== "ok"}
        title={reason === "ok" ? undefined : BID_REASONS[reason]}
        onclick={place}
      >
        Bid
      </Button>
    </div>
    <Button
      variant="outline"
      class="h-14 px-4 text-base"
      disabled={pending || passReason !== "ok"}
      title={passReason === "ok" ? undefined : BID_REASONS[passReason]}
      onclick={() => send(pass)}
    >
      Pass
    </Button>
  </div>

  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</section>
