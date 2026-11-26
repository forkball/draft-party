<script lang="ts">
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
  const quick = $derived([
    { step: 1, amount: high + 1 },
    { step: 5, amount: high + 5 },
  ]);
  const check = (amount: number) => bidCheck(view, you, amount, now);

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
</script>

<section aria-label="Bid" class="flex flex-col gap-3 short:gap-2">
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
