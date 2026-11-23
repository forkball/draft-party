<script lang="ts" module>
  /** How long typing has to pause before the offer field is sent. */
  export const OFFER_DEBOUNCE_MS = 300;
</script>

<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import type { DraftActionResult } from "#lib/draft/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    offerField,
    budget,
    setOffer,
    open,
    skip,
    skipTo,
    skipsLeft,
    claim = null,
  }: {
    /** The offer field as the server has it, so a reload picks up where it was. */
    offerField: number;
    budget: number;
    setOffer: (amount: number) => Promise<DraftActionResult>;
    open: (amount: number) => Promise<DraftActionResult>;
    skip: () => Promise<DraftActionResult>;
    /**
     * Who opens if you skip: a name, `null` if nobody's left so the artist is
     * dropped, or `undefined` if you can't skip.
     */
    skipTo: string | null | undefined;
    /** How many more times you can skip this draft. */
    skipsLeft: number;
    /**
     * Why there's no offer to make, only the artist to claim for free (or skip):
     * everyone else skipped, or nobody else can bid. `null` to make an offer.
     */
    claim?: "skipped" | "alone" | null;
  } = $props();

  const id = $props.id();
  let amount = $state<number | null>(untrack(() => offerField));
  let pending = $state(false);
  let error = $state("");
  let timer: ReturnType<typeof setTimeout> | undefined;

  const invalid = $derived.by(() => {
    if (amount === null || !Number.isSafeInteger(amount)) return BID_REASONS.invalid_amount;
    if (amount < 0) return "An offer can't be negative.";
    if (amount > budget) return `You have $${budget} left.`;
    return "";
  });

  // The offer field is saved on the server as the opener types, because it's
  // submitted if the opening countdown runs out. Debounced, so a burst of typing
  // sends one update.
  function oninput() {
    clearTimeout(timer);
    error = "";
    if (invalid) return;
    const value = amount!;
    timer = setTimeout(() => {
      void setOffer(value).then((result) => {
        if (!result.ok) error = actionFailureMessage(result.code);
      });
    }, OFFER_DEBOUNCE_MS);
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (invalid || pending) return;
    // Opening sends the amount itself, so a pending offer update is moot.
    clearTimeout(timer);
    pending = true;
    error = "";
    const result = await open(amount!);
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
  }

  async function onskip() {
    if (pending) return;
    clearTimeout(timer);
    pending = true;
    error = "";
    const result = await skip();
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
  }

  async function onclaim() {
    if (pending) return;
    clearTimeout(timer);
    pending = true;
    error = "";
    const result = await open(0);
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
  }

  onDestroy(() => clearTimeout(timer));
</script>

<form class="flex flex-col gap-2" onsubmit={submit} aria-label="Opening offer">
  {#if claim}
    <Button type="button" size="lg" class="h-12 text-base" disabled={pending} onclick={onclaim}>
      {pending ? "Claiming…" : "Claim for free"}
    </Button>
  {:else}
    <Label for={id}>Your opening offer</Label>
    <div class="flex gap-2">
      <div class="relative flex flex-1 items-center">
        <span class="pointer-events-none absolute left-3 text-muted-foreground" aria-hidden="true"
          >$</span
        >
        <Input
          {id}
          type="number"
          inputmode="numeric"
          min={0}
          max={budget}
          step={1}
          bind:value={amount}
          {oninput}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${id}-hint` : undefined}
          class="h-12 pl-7 font-mono text-lg [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </div>
      <Button type="submit" size="lg" class="h-12 px-6 text-base" disabled={!!invalid || pending}>
        {pending ? "Opening…" : `Open at $${amount ?? 0}`}
      </Button>
    </div>
    {#if invalid}<p id="{id}-hint" class="text-sm text-muted-foreground">{invalid}</p>{/if}
  {/if}
  {#if skipTo !== undefined}
    <Button
      type="button"
      variant="outline"
      size="lg"
      class="h-12"
      disabled={pending}
      onclick={onskip}
    >
      Skip this artist
      <span
        class="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums"
        >{skipsLeft} left</span
      >
    </Button>
    {#if skipTo === null}
      <p class="text-sm text-muted-foreground">
        {claim === "alone"
          ? "Nobody else can take them. If you skip, nobody gets this artist and the next one comes up."
          : "Everyone else skipped. If you skip too, nobody gets this artist and the next one comes up."}
      </p>
    {/if}
  {:else if skipsLeft === 0}
    <p class="text-sm text-muted-foreground">{BID_REASONS.no_skips_left}</p>
  {/if}
  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</form>
