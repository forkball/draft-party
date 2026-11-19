<script lang="ts">
  import type { DraftView } from "@draft/api";
  import type { DraftActionResult } from "#lib/draft/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { bidCheck, passCheck, playersInLot } from "#lib/draft/view.ts";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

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

  const id = $props.id();
  let custom = $state<number | null>(null);
  let pending = $state(false);
  let error = $state("");

  const high = $derived(view.lot?.highBid?.amount ?? 0);
  const quick = $derived([
    { step: 1, amount: high + 1 },
    { step: 5, amount: high + 5 },
  ]);
  const check = (amount: number) => bidCheck(view, you, amount, now);
  // Why the smallest bid isn't allowed, which is usually why nothing is.
  const blocked = $derived(check(high + 1));
  const plusFive = $derived(check(high + 5));
  const customCheck = $derived(custom === null ? undefined : check(custom));

  const canPass = $derived(passCheck(view, you, "pass", now) === "ok");
  // Folding only differs from passing when someone besides the high bidder could bid after you.
  const canFold = $derived(passCheck(view, you, "fold", now) === "ok" && playersInLot(view) > 2);

  // With only you and the high bidder left, there's nobody to outbid you but
  // them, so the amount is a formality: claim at the lowest price, or pass.
  const claiming = $derived(blocked === "ok" && playersInLot(view) <= 2);

  async function send(action: () => Promise<DraftActionResult>) {
    pending = true;
    error = "";
    const result = await action();
    pending = false;
    if (!result.ok) error = actionFailureMessage(result.code);
    return result.ok;
  }

  async function place(amount: number) {
    if (pending || check(amount) !== "ok") return;
    if (await send(() => bid(amount))) custom = null;
  }

  function submitCustom(event: SubmitEvent) {
    event.preventDefault();
    if (custom !== null) void place(custom);
  }
</script>

<section aria-label="Bid" class="flex flex-col gap-3">
  {#if claiming}
    <Button
      size="lg"
      class="h-14 flex-col gap-0 text-base"
      disabled={pending}
      onclick={() => place(high + 1)}
    >
      <span class="font-mono text-lg font-bold tabular-nums">Claim for ${high + 1}</span>
    </Button>
  {:else}
    <div class="grid grid-cols-2 gap-2">
      {#each quick as { step, amount } (step)}
        {@const reason = check(amount)}
        <Button
          size="lg"
          class="h-14 flex-col gap-0 text-base"
          disabled={pending || reason !== "ok"}
          title={reason === "ok" ? undefined : BID_REASONS[reason]}
          onclick={() => place(amount)}
        >
          <span class="font-mono text-lg font-bold tabular-nums">Bid ${amount}</span>
          <span class="text-xs opacity-80">+${step}</span>
        </Button>
      {/each}
    </div>
  {/if}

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

  {#if !claiming}
    <form class="flex items-end gap-2" onsubmit={submitCustom}>
      <div class="flex flex-1 flex-col gap-1.5">
        <Label for={id}>Your own amount</Label>
        <div class="relative flex items-center">
          <span class="pointer-events-none absolute left-3 text-muted-foreground" aria-hidden="true"
            >$</span
          >
          <Input
            {id}
            type="number"
            inputmode="numeric"
            min={high + 1}
            step={1}
            bind:value={custom}
            aria-invalid={customCheck && customCheck !== "ok" ? true : undefined}
            aria-describedby="{id}-reason"
            class="h-11 pl-7 font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        </div>
      </div>
      <Button
        type="submit"
        variant="outline"
        class="h-11 px-5"
        disabled={pending || customCheck !== "ok"}
      >
        {pending ? "Bidding…" : "Bid"}
      </Button>
    </form>
  {/if}

  <p id="{id}-reason" class="min-h-5 text-sm text-muted-foreground" data-testid="bid-reason">
    {#if pending}
      Waiting for the server…
    {:else if blocked !== "ok"}
      {BID_REASONS[blocked]}
    {:else if customCheck && customCheck !== "ok"}
      {BID_REASONS[customCheck]}
    {:else if plusFive !== "ok"}
      +$5: {BID_REASONS[plusFive]}
    {/if}
  </p>
  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</section>
