<script lang="ts">
  import type { Snippet } from "svelte";
  import { money } from "#lib/format.ts";

  let {
    amount = $bindable(),
    min,
    max,
    budget,
    label,
    status = null,
    holding = 0,
    disabled = false,
    onchange,
    children,
  }: {
    amount: number;
    min: number;
    max: number;
    /** What you have, to say what the amount would leave you. */
    budget: number;
    /** The slider's accessible name, like "Your bid". */
    label: string;
    /**
     * Why there's no amount to choose right now, shown in its place: an amount
     * there would read like an offer you're making.
     */
    status?: string | null;
    /**
     * The high bid you hold, which winning would take from your budget: shown
     * with the status, so it says what you'd have left and not what you have.
     */
    holding?: number;
    disabled?: boolean;
    /** Called when the player moves the amount, not when the parent sets it. */
    onchange?: (amount: number) => void;
    /** The button that sends the amount, joined onto the control's right end. */
    children: Snippet;
  } = $props();

  const left = $derived(`${money(budget - amount)} left`);
  // Where the amount sits on the track, as a percentage of the range.
  const position = $derived(max <= min ? 100 : ((amount - min) / (max - min)) * 100);

  function set(value: number) {
    const next = Math.min(Math.max(value, min), max);
    if (next === amount) return;
    amount = next;
    onchange?.(next);
  }

  // Dragging sideways spreads the whole range over about the control's width,
  // but never so finely that a dollar is under 6px or so coarsely that it's over 24px.
  let drag: { pointerId: number; x: number; from: number; px: number } | undefined;
  function grab(event: PointerEvent) {
    if (disabled) return;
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
    if (disabled) return;
    if (event.key === "Home") set(min);
    else if (event.key === "End") set(max);
    else if (event.key in KEY_STEPS) set(amount + KEY_STEPS[event.key]!);
    else return;
    event.preventDefault();
  }
</script>

<!-- One control: the amount, what it would leave you, and the button that sends
     it. Drag the amount sideways or use the arrow keys; the track shows where it
     sits in the range. -->
<div class="flex h-16 flex-1 overflow-hidden rounded-md border bg-background">
  {#if status}
    <div class="flex flex-1 items-center justify-between gap-2 px-3" data-testid="amount-status">
      <span class="truncate text-base font-semibold">{status}</span>
      <span class="shrink-0 text-sm text-muted-foreground tabular-nums" data-testid="amount-left"
        >{holding > 0
          ? `${money(budget - holding)} left if you win`
          : `${money(budget)} left`}</span
      >
    </div>
  {:else}
    <div
      role="slider"
      tabindex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={amount}
      aria-valuetext="{money(amount)}, {left}"
      aria-disabled={disabled || undefined}
      class="relative flex flex-1 cursor-ew-resize touch-none items-center justify-between gap-2 px-4 pb-4 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      onpointerdown={grab}
      onpointermove={slide}
      onpointerup={letGo}
      onpointercancel={letGo}
      {onkeydown}
    >
      <span class="font-mono text-xl font-bold tabular-nums">{money(amount)}</span>
      <span class="text-sm text-muted-foreground tabular-nums" data-testid="amount-left"
        >{left}</span
      >
      <span class="absolute inset-x-4 bottom-3.5 h-1.5 rounded-full bg-muted" aria-hidden="true">
        <span class="block h-full rounded-full bg-primary" style:width="{position}%"></span>
        <span
          class="absolute top-1/2 size-5 -translate-1/2 rounded-full border-2 border-primary bg-background shadow-sm"
          style:left="{position}%"
        ></span>
      </span>
    </div>
  {/if}
  {@render children()}
</div>
