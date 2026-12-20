<script lang="ts">
  import { serverTime } from "#lib/live/clock.ts";
  import { plural } from "#lib/format.ts";
  import type { Snippet } from "svelte";
  import { cn } from "#lib/components/ui/shadcn.ts";

  /** Under this, the countdown turns urgent. */
  const URGENT_MS = 3000;

  let {
    deadline,
    serverOffset,
    durationMs,
    label,
    large = false,
    children,
  }: {
    /** When it ends, in server time (epoch ms). */
    deadline: number;
    /** How far the server's clock is ahead of this device's. */
    serverOffset: number;
    /** The full length, for the bar. */
    durationMs: number;
    /** What's counting down, like "Bidding ends in". */
    label: string;
    /** For a screen across the room, like a shared display: a bigger number and bar. */
    large?: boolean;
    /** Shown instead of the label, which the timer still reads out. */
    children?: Snippet;
  } = $props();

  let remaining = $state(0);

  // Redrawn every frame, so the bar moves smoothly and the number changes the
  // moment the second does. The deadline moves when a bid lands, which restarts this.
  $effect(() => {
    const end = deadline;
    const offset = serverOffset;
    let frame = 0;
    const draw = () => {
      remaining = Math.max(0, end - serverTime(offset));
      if (remaining > 0) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  });

  const seconds = $derived(Math.ceil(remaining / 1000));
  const urgent = $derived(remaining > 0 && remaining < URGENT_MS);
  const fraction = $derived(Math.min(1, remaining / durationMs));
</script>

<div class="flex flex-col gap-1.5" data-urgent={urgent}>
  <div class="flex items-baseline justify-between gap-2">
    {#if children}
      {@render children()}
    {:else}
      <span class={cn("text-muted-foreground", large ? "text-2xl" : "text-sm")}>{label}</span>
    {/if}
    <!-- Keyed by the deadline, so the number pulses whenever the countdown resets. -->
    {#key deadline}
      <span
        role="timer"
        aria-label="{label} {plural(seconds, 'second')}"
        class={cn(
          "animate-in font-mono text-2xl font-bold tabular-nums duration-300 zoom-in-125",
          large && "text-7xl leading-none",
          urgent && "text-destructive motion-safe:animate-pulse",
        )}>{seconds}s</span
      >
    {/key}
  </div>
  <div
    class={cn("overflow-hidden rounded-full bg-muted", large ? "h-4" : "h-1.5")}
    aria-hidden="true"
  >
    <div
      class={cn("h-full rounded-full bg-primary", urgent && "bg-destructive")}
      style:width="{fraction * 100}%"
    ></div>
  </div>
</div>
