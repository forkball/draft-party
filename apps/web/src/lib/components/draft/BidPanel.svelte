<script lang="ts">
  import type { DraftView } from "@draft/api";
  import type { DraftActionResult } from "#lib/draft/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { bidCheck, passCheck, playersInLot } from "#lib/draft/view.ts";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";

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
  let pending = $state(false);
  let error = $state("");
  let custom = $state<number | null>(null);

  const high = $derived(view.lot?.highBid?.amount ?? 0);
  const quick = $derived([
    { step: 1, amount: high + 1 },
    { step: 5, amount: high + 5 },
  ]);
  const check = (amount: number) => bidCheck(view, you, amount, now);

  // A number input reads as empty while it's blank or not a number yet.
  const customCheck = $derived(custom == null ? null : check(custom));
  // Only reasons about the amount itself go under the field. The others (passed,
  // folded, holding the high bid) already show on the quick buttons.
  const customHint = $derived.by(() => {
    if (customCheck === "too_low") return `Bid at least $${high + 1}.`;
    if (customCheck === "over_budget" || customCheck === "invalid_amount") {
      return BID_REASONS[customCheck];
    }
    return "";
  });

  const canPass = $derived(passCheck(view, you, "pass", now) === "ok");
  // Folding only differs from passing when someone besides the high bidder could bid after you.
  const canFold = $derived(passCheck(view, you, "fold", now) === "ok" && playersInLot(view) > 2);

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
    await send(() => bid(amount));
  }

  async function submitCustom(event: SubmitEvent) {
    event.preventDefault();
    if (pending || custom == null || customCheck !== "ok") return;
    const amount = custom;
    if (await send(() => bid(amount))) custom = null;
  }
</script>

<section aria-label="Bid" class="flex flex-col gap-3">
  <div class="grid grid-cols-2 gap-2">
    {#each quick as { step, amount } (step)}
      {@const reason = check(amount)}
      <Button
        size="lg"
        class="h-12 gap-2 text-base"
        disabled={pending || reason !== "ok"}
        title={reason === "ok" ? undefined : BID_REASONS[reason]}
        onclick={() => place(amount)}
      >
        <span class="font-mono text-lg font-bold tabular-nums">Bid ${amount}</span>
        <span class="text-xs font-normal opacity-80">+${step}</span>
      </Button>
    {/each}
  </div>

  <form class="flex flex-col gap-1.5" aria-label="Bid an amount" onsubmit={submitCustom}>
    <div class="flex gap-2">
      <div class="relative flex flex-1 items-center">
        <span class="pointer-events-none absolute left-3 text-muted-foreground" aria-hidden="true"
          >$</span
        >
        <Input
          {id}
          type="number"
          inputmode="numeric"
          min={high + 1}
          max={view.players[you]?.budget}
          step={1}
          placeholder={String(high + 1)}
          aria-label="Your bid"
          bind:value={custom}
          oninput={() => (error = "")}
          aria-invalid={customHint ? true : undefined}
          aria-describedby={customHint ? `${id}-hint` : undefined}
          class="h-11 pl-7 font-mono text-lg [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </div>
      <Button
        type="submit"
        size="lg"
        class="h-11 px-6 font-mono text-base font-bold tabular-nums"
        disabled={pending || customCheck !== "ok"}
        title={customCheck && customCheck !== "ok" ? BID_REASONS[customCheck] : undefined}
      >
        {customCheck === "ok" ? `Bid $${custom}` : "Bid"}
      </Button>
    </div>
    {#if customHint}<p id="{id}-hint" class="text-sm text-muted-foreground">{customHint}</p>{/if}
  </form>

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
