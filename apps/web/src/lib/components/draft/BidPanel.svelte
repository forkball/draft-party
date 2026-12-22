<script lang="ts">
  import { untrack } from "svelte";
  import { money } from "#lib/format.ts";
  import type { DraftView } from "@draft/api";
  import { minBid } from "@draft/game";
  import type { DraftActionResult } from "#lib/live/live-draft-events.ts";
  import { actionFailureMessage, BID_REASONS } from "#lib/draft/messages.ts";
  import { bidCheck, passCheck } from "#lib/draft/view.ts";
  import { Button } from "../ui/button/index.ts";
  import AmountControl from "./AmountControl.svelte";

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
  const min = $derived(view.lot ? minBid(view.lot) : 1);
  const budget = $derived(view.players[you]?.budget ?? 0);
  const max = $derived(Math.max(budget, min));

  let amount = $state(untrack(() => min));
  // When someone outbids the chosen amount, it moves up to the new minimum, so
  // the button always offers a bid that can win.
  $effect.pre(() => {
    if (untrack(() => amount) < min) amount = min;
  });

  const reason = $derived(bidCheck(view, you, amount, now));
  // The amount only ever lands on bids that could be made, so a rejection means
  // there's no bid to make right now, and the control says why instead. Short,
  // to fit on one line; the Bid button's tooltip has the full reason.
  const status = $derived.by(() => {
    switch (reason) {
      case "ok":
        return null;
      case "already_high_bidder":
        return "You're winning";
      case "passed":
        return "You passed";
      case "skipped":
        return "You skipped";
      case "over_budget":
        return high ? `Can't beat ${money(high)}` : "You're out of money";
      case "lot_closed":
        return "Bidding's over";
      default:
        return BID_REASONS[reason].replace(/\.$/, "");
    }
  });

  const passReason = $derived(passCheck(view, you, now));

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

<section aria-label="Bid" class="flex flex-col gap-2">
  <div class="flex">
    <AmountControl
      bind:amount
      {min}
      {max}
      {budget}
      label="Your bid"
      {status}
      holding={reason === "already_high_bidder" ? high : 0}
      disabled={pending}
    >
      <Button
        class="h-full rounded-none border-0 px-6 text-base active:not-aria-[haspopup]:translate-y-0"
        aria-label={status ? "Bid" : `Bid ${money(amount)}`}
        disabled={pending || reason !== "ok"}
        title={reason === "ok" ? undefined : BID_REASONS[reason]}
        onclick={place}
      >
        Bid
      </Button>
    </AmountControl>
  </div>
  <!-- Under the bid line, like Skip under the opening offer, so the amount gets
       the full width. -->
  <Button
    variant="outline"
    class="h-11 text-sm"
    disabled={pending || passReason !== "ok"}
    title={passReason === "ok" ? undefined : BID_REASONS[passReason]}
    onclick={() => send(pass)}
  >
    Pass
  </Button>

  {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
</section>
