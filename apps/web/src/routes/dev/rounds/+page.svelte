<script lang="ts">
  // Throwaway mockup of the round visuals. Not for commit.
  import * as Card from "#lib/components/ui/card/index.ts";
  import CrownIcon from "@lucide/svelte/icons/crown";
  import XIcon from "@lucide/svelte/icons/x";
  import { colorValue } from "#lib/players/colors.ts";
  import type { PlayerColor } from "@draft/api";

  type Dot = { won?: PlayerColor; dropped?: boolean; current?: boolean };
  type Slot = { tier: number; name?: string; price?: number; missed?: boolean };
  type P = {
    name: string;
    color: PlayerColor;
    budget: number;
    count: number;
    needs: boolean;
    high?: boolean;
  };

  const lineup = (current: number): Slot[] =>
    [
      { tier: 1 },
      { tier: 2 },
      { tier: 3 },
      { tier: 4, missed: true },
      { tier: 5, name: "Paper Comets", price: 3 },
    ].map((s) => (s.tier === current ? { ...s } : s));

  const frames: {
    title: string;
    artist: string;
    bid: number;
    dots: Dot[];
    players: P[];
    urgency: "calm" | "amber" | "red";
  }[] = [
    {
      title: "Mid round",
      artist: "Glass Cathedral",
      bid: 6,
      urgency: "calm",
      dots: [{ won: "orange" }, { dropped: true }, { won: "green" }, { current: true }, {}, {}, {}],
      players: [
        { name: "Ana", color: "blue", budget: 21, count: 1, needs: true },
        { name: "Ben", color: "orange", budget: 14, count: 2, needs: false, high: true },
        { name: "Cal", color: "green", budget: 18, count: 2, needs: false },
        { name: "Dan", color: "pink", budget: 27, count: 0, needs: true },
      ],
    },
    {
      title: "Running out",
      artist: "Saint Juniper",
      bid: 4,
      urgency: "amber",
      dots: [
        { won: "orange" },
        { dropped: true },
        { won: "green" },
        { won: "orange" },
        { dropped: true },
        { current: true },
        {},
      ],
      players: [
        { name: "Ana", color: "blue", budget: 21, count: 1, needs: true, high: true },
        { name: "Ben", color: "orange", budget: 9, count: 3, needs: false },
        { name: "Cal", color: "green", budget: 18, count: 2, needs: false },
        { name: "Dan", color: "pink", budget: 27, count: 0, needs: true },
      ],
    },
    {
      title: "Last lot",
      artist: "Neon Harbor",
      bid: 9,
      urgency: "red",
      dots: [
        { won: "orange" },
        { dropped: true },
        { won: "green" },
        { won: "orange" },
        { dropped: true },
        { won: "blue" },
        { current: true },
      ],
      players: [
        { name: "Ana", color: "blue", budget: 17, count: 2, needs: false },
        { name: "Ben", color: "orange", budget: 9, count: 3, needs: false, high: true },
        { name: "Cal", color: "green", budget: 18, count: 2, needs: false },
        { name: "Dan", color: "pink", budget: 27, count: 0, needs: true },
      ],
    },
  ];
  const TIER = 3;
  const urgencyColor = {
    calm: "var(--primary)",
    amber: "oklch(0.78 0.16 75)",
    red: "oklch(0.6 0.22 25)",
  };
</script>

{#snippet tierMark(tier: number, size = "h-4")}
  <!-- Five rising bars, as many lit as the tier is high: the stage, without words. -->
  <span class="inline-flex items-end gap-[2px] {size}" aria-hidden="true">
    {#each [1, 2, 3, 4, 5] as b (b)}
      <span
        class="w-[3px] rounded-sm {b <= 6 - tier ? 'bg-foreground' : 'bg-muted-foreground/25'}"
        style:height="{b * 20}%"
      ></span>
    {/each}
  </span>
{/snippet}

<div class="mx-auto grid max-w-md grid-cols-1 gap-10 p-0">
  {#each frames as f (f.title)}
    <div class="flex flex-col gap-3" data-frame>
      <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{f.title}</p>

      <!-- Round tracker -->
      <div
        class="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
        style:border-color={f.urgency === "calm" ? undefined : urgencyColor[f.urgency]}
        style:box-shadow={f.urgency === "calm" ? undefined : `0 0 0 1px ${urgencyColor[f.urgency]}`}
      >
        {@render tierMark(TIER, "h-5")}
        <div class="flex flex-1 items-center justify-between gap-1.5">
          {#each f.dots as d, i (i)}
            {#if d.won}
              <span class="size-4 rounded-full" style:background-color={colorValue(d.won)}></span>
            {:else if d.dropped}
              <span
                class="flex size-4 items-center justify-center rounded-full border border-muted-foreground/40"
              >
                <XIcon class="size-3 text-muted-foreground" />
              </span>
            {:else if d.current}
              <span class="relative flex size-4">
                <span
                  class="absolute inline-flex size-full animate-ping rounded-full opacity-60"
                  style:background-color={urgencyColor[f.urgency]}
                ></span>
                <span
                  class="relative size-4 rounded-full ring-2 ring-offset-2 ring-offset-card"
                  style:--tw-ring-color={urgencyColor[f.urgency]}
                  style:background-color={urgencyColor[f.urgency]}
                ></span>
              </span>
            {:else}
              <span
                class="size-4 rounded-full border-2"
                style:border-color={f.urgency === "calm"
                  ? "color-mix(in oklch, var(--muted-foreground) 35%, transparent)"
                  : urgencyColor[f.urgency]}
              ></span>
            {/if}
          {/each}
        </div>
      </div>

      <!-- Lot card -->
      <Card.Root size="sm">
        <Card.Content class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <span class="flex size-11 shrink-0 items-center justify-center rounded-md bg-muted">
                {@render tierMark(TIER, "h-6")}
              </span>
              <h2 class="text-2xl leading-tight font-bold tracking-tight">{f.artist}</h2>
            </div>
            <span
              class="inline-flex items-start text-6xl leading-none font-black tracking-tighter text-primary tabular-nums"
            >
              <span class="mt-1.5 mr-0.5 text-3xl font-extrabold">$</span>{f.bid}
            </span>
          </div>

          <!-- Player strip -->
          <ol class="grid grid-cols-2 gap-1.5">
            {#each f.players as p (p.name)}
              <li
                class="flex min-w-0 flex-col gap-1 rounded-md border bg-card px-2 pt-1 pb-1.5 text-xs {p.high
                  ? 'ring-2'
                  : ''} {p.needs ? '' : 'opacity-80'}"
                style:--tw-ring-color={p.high ? colorValue(p.color) : undefined}
              >
                <div class="flex h-5 items-center gap-1.5">
                  {#if p.needs}
                    <!-- Still needs one from this round -->
                    <span
                      class="size-3 shrink-0 rounded-full border-2"
                      style:border-color={f.urgency === "calm"
                        ? "var(--foreground)"
                        : urgencyColor[f.urgency]}
                    ></span>
                  {:else}
                    <span class="size-3 shrink-0 rounded-full bg-foreground/80"></span>
                  {/if}
                  <span class="truncate text-sm font-medium">{p.name}</span>
                  {#if p.high}
                    <CrownIcon
                      class="ml-auto size-3.5 text-foreground/70"
                      style="fill: {colorValue(p.color)}"
                    />
                  {/if}
                  <span class="{p.high ? '' : 'ml-auto'} font-mono font-semibold tabular-nums"
                    >${p.budget}</span
                  >
                </div>
                <span class="flex gap-0.5">
                  {#each { length: 5 }, i (i)}
                    <span
                      class="h-1 flex-1 rounded-full bg-muted-foreground/25"
                      style:background-color={i < p.count ? colorValue(p.color) : undefined}
                    ></span>
                  {/each}
                </span>
              </li>
            {/each}
          </ol>
        </Card.Content>
      </Card.Root>

      <!-- Your lineup: a slot per tier -->
      <Card.Root size="sm">
        <Card.Content>
          <ol class="flex flex-col gap-1.5">
            {#each lineup(TIER) as s (s.tier)}
              {@const filled =
                f.title === "Last lot" && s.tier === TIER
                  ? { ...s, name: "Saint Juniper", price: 4 }
                  : s}
              {@const live = s.tier === TIER && !filled.name}
              <li
                class="flex h-9 items-center gap-3 rounded-md border px-2.5
                  {filled.name ? 'bg-card' : ''}
                  {filled.missed ? 'border-dashed opacity-50' : ''}
                  {!filled.name && !filled.missed && !live ? 'border-dashed' : ''}"
                style:border-color={live ? urgencyColor[f.urgency] : undefined}
                style:box-shadow={live
                  ? `0 0 0 2px ${urgencyColor[f.urgency]}, 0 0 14px ${urgencyColor[f.urgency]}`
                  : undefined}
                style:background-color={filled.name
                  ? `color-mix(in srgb, ${colorValue("blue")} 16%, var(--card))`
                  : undefined}
              >
                {@render tierMark(s.tier)}
                {#if filled.name}
                  <span class="flex-1 truncate text-sm font-medium">{filled.name}</span>
                  <span class="font-mono text-sm tabular-nums">${filled.price}</span>
                {:else if filled.missed}
                  <span class="flex flex-1 justify-center"
                    ><XIcon class="size-4 text-muted-foreground" /></span
                  >
                {:else}
                  <span class="flex-1"></span>
                {/if}
              </li>
            {/each}
          </ol>
        </Card.Content>
      </Card.Root>
    </div>
  {/each}
</div>

<!-- Poster with a missed slot -->
<div class="mx-auto max-w-md p-4" data-poster>
  <p class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Poster</p>
  <div
    class="flex flex-col items-center gap-2 rounded-xl border bg-gradient-to-b from-primary/25 to-card p-6 text-center"
  >
    <p class="text-3xl font-black tracking-tight">Neon Harbor</p>
    <p class="text-xl font-bold">Glass Cathedral</p>
    <p class="text-lg font-semibold">Saint Juniper</p>
    <p
      class="flex h-7 w-40 items-center justify-center rounded border-2 border-dashed border-muted-foreground/40"
    ></p>
    <p class="text-sm">Paper Comets</p>
  </div>
</div>
