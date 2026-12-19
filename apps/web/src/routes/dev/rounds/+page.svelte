<script lang="ts">
  // Throwaway mockup: the round as a row of its lots, tied to the artist up now.
  import { SCENARIOS, viewOf, FIXTURE_T0 } from "#lib/fixtures/draft.ts";
  import PlayerStrip from "#lib/components/draft/PlayerStrip.svelte";
  import * as Card from "#lib/components/ui/card/index.ts";
  import PlayIcon from "@lucide/svelte/icons/play";
  import XIcon from "@lucide/svelte/icons/x";
  import { colorValue } from "#lib/players/colors.ts";
  import type { PlayerColor } from "@draft/api";
  import { tierLabel } from "@draft/festival";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { slide } from "svelte/transition";
  import Countdown from "#lib/components/draft/Countdown.svelte";
  import Checkbox from "#lib/components/ui/Checkbox.svelte";
  import BidPanel from "#lib/components/draft/BidPanel.svelte";
  import DraftSettings from "#lib/components/rooms/DraftSettings.svelte";
  import type { DraftActionResult } from "#lib/live/live-draft-events.ts";

  type Done = { artist: string; price?: number; color?: PlayerColor; dropped?: boolean };
  type Frame = { title: string; done: Done[]; artist: string; bid: number; tier: number };

  const big = new URLSearchParams(window.location.search).get("n") === "8";
  const { build, viewer } = big ? SCENARIOS["Full room, bidding"] : SCENARIOS.Bidding;
  const view = viewOf(build(FIXTURE_T0).state, viewer);
  const PALETTE: PlayerColor[] = [
    "blue",
    "orange",
    "green",
    "pink",
    "purple",
    "yellow",
    "teal",
    "red",
  ];
  const colors: Record<string, PlayerColor> = Object.fromEntries(
    PALETTE.map((c, i) => [`p${i + 1}`, c]),
  );
  const ids: Record<string, string> = Object.fromEntries(PALETTE.map((c, i) => [c, `p${i + 1}`]));

  const small: Done[] = [
    { artist: "Tidepool", price: 4, color: "orange" },
    { artist: "Velour", dropped: true },
    { artist: "Ghost Orchard", price: 3, color: "blue" },
    { artist: "Kite Season", price: 2, color: "orange" },
    { artist: "Arrowhead", price: 5, color: "blue" },
  ];
  const large: Done[] = [
    { artist: "Tidepool", price: 4, color: "orange" },
    { artist: "Velour", price: 12, color: "pink" },
    { artist: "Ghost Orchard", dropped: true },
    { artist: "Kite Season", price: 2, color: "green" },
    { artist: "Arrowhead", price: 7, color: "purple" },
    { artist: "Sundial", price: 1, color: "teal" },
    { artist: "Velvet", price: 10, color: "blue" },
    { artist: "Copper Tides", dropped: true },
    { artist: "Hollow Pines", price: 3, color: "yellow" },
    { artist: "Fern & Fable", price: 15, color: "orange" },
  ];
  const LOTS = big ? 11 : 6; // players + 3
  const pick = (n: number, artist: string, bid: number, title: string, tier: number): Frame => ({
    title,
    tier,
    done: (big ? large : small).slice(0, n),
    artist,
    bid,
  });
  const deadline = Date.now() + 7000;
  // One frame with the bid controls under it, for checking a small phone.
  const se = new URLSearchParams(window.location.search).has("se");
  const frames: Frame[] = se
    ? [pick(8, "Glass Cathedral", 11, "Bidding", 3)]
    : big
      ? [
          pick(3, "Little Thunder", 3, "Openers, mid round", 5),
          pick(8, "Glass Cathedral", 11, "Mid-card, running out", 3),
          pick(10, "Neon Harbor", 1, "Headliners, last lot", 1),
        ]
      : [
          pick(2, "Ghost Orchard", 3, "Mid round", 5),
          pick(4, "Arrowhead", 2, "Running out", 5),
          pick(5, "Little Thunder", 1, "Last lot", 5),
        ];

  // Which lot's artist shows, per frame. One starts open, to show what a tap does.
  // Whether each frame shows its round's lots. Closed until tapped; one starts open to show it.
  let results = $state<Record<string, boolean>>({ "Mid-card, running out": true });
  let expanded = $state<Record<string, number | null>>({ "Mid-card, running out": 6 });

  // The players as they'd stand after the round's wins so far.
  function viewAfter(done: Done[]) {
    const players = structuredClone(view.players);
    for (const d of done) {
      if (!d.color) continue;
      const p = players[ids[d.color]!]!;
      p.budget -= d.price!;
      p.lineup = [
        ...p.lineup,
        {
          ...(p.lineup[0] ?? {}),
          artistId: d.artist,
          price: d.price!,
        } as (typeof p.lineup)[number],
      ];
    }
    const lot = view.lot && {
      ...view.lot,
      highBid: { playerId: "p1", amount: frames[0]!.bid },
      deadline,
    };
    return { ...view, players, lot: se ? lot : view.lot };
  }
  const noop = () => Promise.resolve({ ok: true } as unknown as DraftActionResult);
</script>

{#if se}<DraftSettings />{/if}
<div class="mx-auto grid max-w-md grid-cols-1 {se ? 'gap-3' : 'gap-10'}">
  {#each frames as f (f.title)}
    {@const now = f.done.length}
    {@const last = now === LOTS - 1}
    <div class="flex flex-col gap-3" data-frame>
      {#if !se}
        <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {f.title}
        </p>
      {/if}
      <Card.Root size="sm">
        <Card.Content class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 flex-col items-start gap-1">
              <h2 class="text-2xl leading-tight font-bold tracking-tight">{f.artist}</h2>
              <div class="flex items-center gap-2">
                <span
                  class="flex size-7 items-center justify-center rounded-full border bg-secondary"
                  aria-label="Play a sample"><PlayIcon class="ml-0.5 size-3 fill-current" /></span
                >
              </div>
            </div>
            <p class="flex shrink-0 flex-col items-end">
              <span
                class="inline-flex items-start text-5xl leading-none font-black tracking-tighter text-primary tabular-nums"
                ><span class="mt-1 mr-0.5 text-2xl font-extrabold">$</span>{f.bid}</span
              >
              <span class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >High bid</span
              >
            </p>
          </div>
          <!-- The draft's rounds, opener to headliner. This one opens its lots. -->
          <div class="flex items-center gap-1">
            {#each [5, 4, 3, 2, 1] as t (t)}
              {#if t > f.tier}
                <span
                  class="flex h-6 flex-1 items-center justify-center rounded-full bg-muted-foreground/20"
                  ><CheckIcon class="size-3 text-muted-foreground" /></span
                >
              {:else if t === f.tier}
                <button
                  type="button"
                  onclick={() => (results[f.title] = !results[f.title])}
                  aria-expanded={!!results[f.title]}
                  class="flex h-6 flex-[3] items-center justify-center gap-1.5 rounded-full text-[11px] leading-none font-bold bg-primary text-primary-foreground"
                >
                  {tierLabel(t)}
                  <span class="leading-none font-semibold tabular-nums opacity-80"
                    >{now + 1}/{LOTS}</span
                  >
                  <ChevronDownIcon
                    class="size-3.5 transition-transform {results[f.title] ? 'rotate-180' : ''}"
                  />
                </button>
              {:else}
                <span
                  class="h-6 flex-1 rounded-full border border-dashed border-muted-foreground/30"
                ></span>
              {/if}
            {/each}
          </div>
          {#if results[f.title]}
            <div class="-mt-1 flex" transition:slide={{ duration: 200 }}>
              <!-- Scrolls sideways when the round outgrows the card; tap a lot for its artist. -->
              <div
                class="flex flex-1 [scrollbar-width:none] gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] px-2"
                {@attach (el: HTMLElement) => {
                  const current = el.querySelector<HTMLElement>("[data-current]");
                  if (current)
                    el.scrollLeft =
                      current.offsetLeft -
                      el.offsetLeft -
                      (el.clientWidth - current.offsetWidth) / 2;
                }}
              >
                {#each { length: LOTS }, i (i)}
                  {@const d = f.done[i]}
                  {@const open = expanded[f.title] === i}
                  {#if d}
                    <button
                      type="button"
                      onclick={() => (expanded[f.title] = open ? null : i)}
                      class="flex h-7 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded border bg-card px-1.5 text-[11px] font-semibold tabular-nums transition-all {d.dropped
                        ? 'border-dashed opacity-50'
                        : ''} {open ? 'bg-muted' : ''}"
                      style:border-bottom={d.color ? `3px solid ${colorValue(d.color)}` : undefined}
                      aria-expanded={open}
                    >
                      {#if open}<span class="font-sans whitespace-nowrap">{d.artist}</span>{/if}
                      {#if d.dropped}<XIcon class="size-3 text-muted-foreground" />{:else}<span
                          class="font-mono">${d.price}</span
                        >{/if}
                    </button>
                  {:else if i === now}
                    <span
                      data-current
                      class="flex h-7 min-w-10 shrink-0 items-center justify-center rounded border-2 px-1.5 font-mono text-[11px] font-bold tabular-nums {last
                        ? 'border-destructive bg-destructive/10 text-destructive'
                        : 'border-primary bg-primary/10 text-primary'}">${f.bid}</span
                    >
                  {:else}
                    <span
                      class="h-7 min-w-10 shrink-0 rounded border border-dashed border-muted-foreground/30"
                    ></span>
                  {/if}
                {/each}
              </div>
            </div>
          {/if}
          <div class="border-t pt-3">
            <PlayerStrip view={viewAfter(f.done)} you={viewer} {colors} />
          </div>
        </Card.Content>
      </Card.Root>
      {#if se}
        <Card.Root size="sm" class="py-3">
          <Card.Content class="gap-2 px-3">
            <Countdown {deadline} serverOffset={0} durationMs={10_000} label="Bidding ends in" />
            <BidPanel
              view={viewAfter(f.done)}
              you={viewer}
              now={Date.now()}
              bid={noop}
              pass={noop}
            />
          </Card.Content>
        </Card.Root>
        <Checkbox class="text-muted-foreground">
          Play a sample of each artist as they come up
        </Checkbox>
      {/if}
    </div>
  {/each}
</div>
