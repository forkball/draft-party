<script lang="ts" module>
  /** How long the amount has to rest before the offer field is sent. */
  export const OFFER_DEBOUNCE_MS = 300;
</script>

<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { MIN_OPENING } from "@draft/game";
  import { plural, money } from "#lib/format.ts";
  import type { DraftActionResult } from "#lib/live/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { Button } from "../ui/button/index.ts";
  import AmountControl from "./AmountControl.svelte";

  let {
    offerField,
    min,
    budget,
    setOffer,
    open,
    skip,
    canSkip,
    skipsLeft,
    claim = false,
  }: {
    /** The offer field as the server has it, so a reload picks up where it was. */
    offerField: number;
    /** The lowest opening offer allowed, as `openingMinimum` says. */
    min: number;
    budget: number;
    setOffer: (amount: number) => Promise<DraftActionResult>;
    open: (amount: number) => Promise<DraftActionResult>;
    skip: () => Promise<DraftActionResult>;
    canSkip: boolean;
    /** How many more times you can skip this draft. */
    skipsLeft: number;
    /** Nobody else can bid, so there's no offer to make, only the artist to claim for free (or skip). */
    claim?: boolean;
  } = $props();

  let amount = $state(untrack(() => Math.min(Math.max(offerField, min), budget)));
  let pending = $state(false);
  let error = $state("");
  let timer: ReturnType<typeof setTimeout> | undefined;

  // The offer field is saved on the server as the opener moves it, because it's
  // submitted if the opening countdown runs out. Debounced, so a drag sends one
  // update once it comes to rest.
  function onchange(value: number) {
    clearTimeout(timer);
    error = "";
    timer = setTimeout(() => {
      void setOffer(value).then((result) => {
        if (!result.ok) error = actionFailureMessage(result.code);
      });
    }, OFFER_DEBOUNCE_MS);
  }

  async function run(action: () => Promise<DraftActionResult>) {
    if (pending) return;
    // Opening or skipping makes a pending offer update moot.
    clearTimeout(timer);
    pending = true;
    error = "";
    const result = await action();
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
  }

  onDestroy(() => clearTimeout(timer));
</script>

<section aria-label="Opening offer" class="flex flex-col gap-2">
  {#if claim}
    <Button size="lg" class="h-16 text-base" disabled={pending} onclick={() => run(() => open(0))}>
      {pending ? "Claiming…" : "Claim for free"}
    </Button>
  {:else}
    <div class="flex">
      <AmountControl
        bind:amount
        {min}
        max={budget}
        {budget}
        label="Your opening offer"
        disabled={pending}
        {onchange}
      >
        <Button
          class="h-full rounded-none border-0 px-6 text-base active:not-aria-[haspopup]:translate-y-0"
          aria-label={pending ? "Opening…" : `Open at ${money(amount)}`}
          disabled={pending}
          onclick={() => run(() => open(amount))}
        >
          {pending ? "Opening…" : "Open"}
        </Button>
      </AmountControl>
    </div>
  {/if}

  <!-- Skip isn't like Pass: it's limited per draft, and it starts the bidding for
       everyone else, or drops the artist when nobody else can bid. So it says
       which, and how many skips are left. -->
  {#if canSkip}
    <Button
      variant="outline"
      class="h-11 justify-between px-3 text-sm"
      disabled={pending}
      onclick={() => run(skip)}
    >
      <span>
        {claim
          ? "Skip, and nobody gets this artist"
          : `Skip, so others can bid from ${money(MIN_OPENING)}`}
      </span>
      <span
        class="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
        >{plural(skipsLeft, "skip")} left</span
      >
    </Button>
  {:else if skipsLeft === 0}
    <p class="text-sm text-muted-foreground">{BID_REASONS.no_skips_left}</p>
  {/if}
  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</section>
