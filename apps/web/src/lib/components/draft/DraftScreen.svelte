<script lang="ts">
  import type { Decade, DraftArtists, DraftView, Genre, PlayerColor } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { LINEUP_SIZE, openerAfterSkip } from "@draft/game";
  import { untrack } from "svelte";
  import { serverTime } from "#lib/live/clock.ts";
  import type { UpdateFeedback } from "#lib/draft/feedback.ts";
  import type { DraftActions } from "#lib/live/live-draft-events.ts";
  import { claimOnly, openingMinimum, skipCheck } from "#lib/draft/view.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import { headerState } from "#lib/session/header.svelte.ts";
  import { Button } from "../ui/button/index.ts";
  import DraftSettings from "../rooms/DraftSettings.svelte";
  import * as Card from "../ui/card/index.ts";
  import BidPanel from "./BidPanel.svelte";
  import Countdown from "./Countdown.svelte";
  import LotCard from "./LotCard.svelte";
  import MyLineup from "./MyLineup.svelte";
  import OpenPanel from "./OpenPanel.svelte";
  import PlayerStrip from "./PlayerStrip.svelte";
  import RoundTrack from "./RoundTrack.svelte";
  import Checkbox from "../ui/Checkbox.svelte";

  /** How often the bid controls recheck the clock, so they turn off when the countdown ends. */
  const CLOCK_MS = 250;
  /** How long a toast, like "Outbid!", stays up. */
  const TOAST_MS = 2500;

  let {
    view,
    artists,
    you,
    serverOffset,
    online,
    actions,
    feedback,
    votingHref,
    genres,
    decades,
    colors,
  }: {
    view: DraftView;
    artists: DraftArtists;
    /** The player whose screen this is. */
    you: string;
    serverOffset: number;
    online?: ReadonlySet<string>;
    actions: DraftActions;
    /** What the latest update meant for this player. `id` changes with every update. */
    feedback?: UpdateFeedback & { id: number };
    /** Where voting is, for when the draft is over. */
    votingHref: string;
    /** The room's genres, for the settings at the top. Budgets show on the player cards. */
    genres?: readonly Genre[];
    /** The room's decades, for the same. */
    decades?: readonly Decade[];
    /** Each player's color, by player ID. */
    colors?: Readonly<Record<string, PlayerColor | null>>;
  } = $props();

  // The site links are a tap away from leaving mid-auction, and no use here.
  $effect(() => {
    headerState.hideNav = true;
    return () => (headerState.hideNav = false);
  });

  let now = $state(serverTime(0));
  $effect(() => {
    const offset = serverOffset;
    now = serverTime(offset);
    const timer = setInterval(() => (now = serverTime(offset)), CLOCK_MS);
    return () => clearInterval(timer);
  });

  // The toast for the update that last outbid this player or brought someone else's skip.
  // Its own effect hides it, so later updates with nothing to flash don't cut it short or
  // keep it up.
  let toast = $state<{ id: number; text: string; alert: boolean }>();
  $effect(() => {
    if (feedback?.outbid) toast = { id: feedback.id, text: "Outbid!", alert: true };
    else if (feedback?.skip) toast = { id: feedback.id, text: feedback.skip, alert: false };
  });
  $effect(() => {
    if (toast === undefined) return;
    const timer = setTimeout(() => (toast = undefined), TOAST_MS);
    return () => clearTimeout(timer);
  });

  const me = $derived(view.players[you]);
  const full = $derived(!!me && me.lineup.length >= LINEUP_SIZE);
  const broke = $derived(!!me && !full && me.budget === 0);
  const lot = $derived(view.lot);
  // With auto-play on, each artist's sample starts as they come up. Either way, a sample
  // stops when their lot ends, so it never plays over the next artist.
  const lotArtist = $derived(view.phase === "complete" ? undefined : lot?.artistId);
  $effect(() => {
    const artistId = lotArtist;
    // Untracked, so stopping it by hand doesn't start it again.
    if (artistId && samplePlayer.autoplay) untrack(() => void samplePlayer.play(artistId));
    return () => {
      if (samplePlayer.current === artistId) samplePlayer.stop();
    };
  });
  $effect(() => () => samplePlayer.stop());

  const canSkip = $derived(skipCheck(view, you, now) === "ok");
  const skipTo = $derived.by(() => {
    if (!canSkip) return undefined;
    const next = openerAfterSkip(view);
    return next === undefined ? null : (view.players[next]?.name ?? "the next player");
  });
</script>

{#snippet roundAndPlayers()}
  <RoundTrack {view} {artists} {colors} />
  <div class="border-t pt-3">
    <PlayerStrip {view} {you} {online} {colors} />
  </div>
{/snippet}

<!-- Read out politely, so new high bids and wins don't cut each other off. -->
<div aria-live="polite" aria-atomic="true" class="sr-only" data-testid="announcer">
  {feedback?.announcements.join(" ")}
</div>

{#if toast}
  <!-- A toast over the page, so it never moves the bid buttons. The live region says it too. -->
  {#key toast.id}
    <div
      class="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
      aria-hidden="true"
    >
      <div
        class={[
          "animate-in rounded-full px-5 py-2.5 text-center font-bold shadow-lg slide-in-from-bottom-4 fade-in",
          toast.alert
            ? "bg-destructive text-lg text-white dark:text-black"
            : "bg-foreground text-base text-background",
        ]}
      >
        {toast.text}
      </div>
    </div>
  {/key}
{/if}

<DraftSettings {genres} {decades} />

{#if view.phase === "complete"}
  <Card.Root>
    <Card.Header>
      <Card.Title><h2>The draft is over</h2></Card.Title>
      <Card.Description>Every round is done. Taking you to voting…</Card.Description>
    </Card.Header>
    <Card.Content class="flex flex-col gap-3">
      <Button href={votingHref} size="lg" class="h-12 w-full text-base">Go to voting</Button>
      <PlayerStrip {view} {you} {online} {colors} />
    </Card.Content>
  </Card.Root>
{:else if !lot}
  <Card.Root role="region" aria-label="Between artists">
    <Card.Content class="flex flex-col gap-3">
      <p class="font-medium">{feedback?.announcements.at(-1) ?? "The next artist is coming up."}</p>
      {#if view.nextLotAt !== null}
        <Countdown
          deadline={view.nextLotAt}
          {serverOffset}
          durationMs={view.settings.lotBreakMs}
          label="Next artist in"
        />
      {/if}
      {@render roundAndPlayers()}
    </Card.Content>
  </Card.Root>
{:else}
  <LotCard
    {lot}
    artist={artists[lot.artistId]}
    players={view.players}
    {you}
    claim={claimOnly(view, you)}
  >
    {@render roundAndPlayers()}
  </LotCard>
  <!-- In a card of its own, so the controls read apart from the players above. -->
  <Card.Root size="sm" class="py-3">
    <Card.Content class="gap-2 px-3">
      <Countdown
        deadline={lot.deadline}
        {serverOffset}
        durationMs={lot.phase === "opening"
          ? view.settings.openTimeoutMs
          : view.settings.bidTimeoutMs}
        label={lot.phase === "opening" ? "Opening offer due in" : "Bidding ends in"}
      >
        <!-- What you can spend sits on the countdown's row while you're waiting. When
             you're bidding or opening, the amount control says what you'd have left instead. -->
        {#if me && !full && lot.phase === "opening" && lot.openerId !== you}
          <p class="flex items-baseline gap-2" data-testid="your-budget">
            <span class="text-sm text-muted-foreground">You have</span>
            <span
              class="text-3xl leading-none font-black tracking-tight tabular-nums short:text-2xl"
              >{money(me.budget)}</span
            >
          </p>
        {:else}
          <span class="text-sm text-muted-foreground">
            {lot.phase === "opening" ? "Opening offer due in" : "Bidding ends in"}
          </span>
        {/if}
      </Countdown>

      {#if lot.phase === "opening" && lot.openerId === you && me}
        {#key lot.artistId}
          <OpenPanel
            offerField={lot.offerField ?? 0}
            min={openingMinimum(view)}
            budget={me.budget}
            setOffer={actions.setOffer}
            open={actions.open}
            skip={actions.skip}
            {skipTo}
            skipsLeft={me.skipsLeft}
            claim={claimOnly(view, you)}
          />
        {/key}
      {:else if lot.phase === "bidding" && me && !full}
        <BidPanel {view} {you} {now} bid={actions.bid} pass={actions.pass} />
      {/if}
    </Card.Content>
  </Card.Root>
{/if}

{#if view.phase !== "complete" && full}
  <p class="rounded-lg bg-muted px-3 py-2 text-sm">
    Your lineup is full, so you're watching the rest of the draft.
  </p>
{:else if view.phase !== "complete" && broke}
  <p class="rounded-lg bg-muted px-3 py-2 text-sm">
    You're out of money. You can still win an artist by opening at $0 when it's your turn, as long
    as nobody bids.
  </p>
{/if}

{#if view.phase !== "complete"}
  <!-- Per device, and off at first, so phones in one room don't all play at once. -->
  <Checkbox
    class="text-muted-foreground"
    bind:checked={() => samplePlayer.autoplay, (on) => samplePlayer.setAutoplay(on)}
  >
    Play a sample of each artist as they come up
  </Checkbox>
{/if}

{#if me}
  <MyLineup {view} {artists} {you} />
{/if}
