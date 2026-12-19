<script lang="ts">
  // Throwaway mockup: the round as a row of its lots, tied to the artist up now.
  import { SCENARIOS, viewOf, FIXTURE_T0 } from "#lib/fixtures/draft.ts";
  import PlayerStrip from "#lib/components/draft/PlayerStrip.svelte";
  import * as Card from "#lib/components/ui/card/index.ts";
  import PlayIcon from "@lucide/svelte/icons/play";
  import XIcon from "@lucide/svelte/icons/x";
  import { colorValue } from "#lib/players/colors.ts";
  import type { PlayerColor } from "@draft/api";

  const { build, viewer } = SCENARIOS.Bidding;
  const view = viewOf(build(FIXTURE_T0).state, viewer);
  const colors: Record<string, PlayerColor> = { p1: "blue", p2: "orange", p3: "green" };

  type Done = { artist: string; price?: number; color?: PlayerColor; dropped?: boolean };
  const frames: { title: string; done: Done[]; artist: string; bid: number }[] = [
    {
      title: "Mid round",
      done: [
        { artist: "Tidepool", price: 4, color: "orange" },
        { artist: "Velour", dropped: true },
      ],
      artist: "Ghost Orchard",
      bid: 3,
    },
    {
      title: "Running out",
      done: [
        { artist: "Tidepool", price: 4, color: "orange" },
        { artist: "Velour", dropped: true },
        { artist: "Ghost Orchard", price: 3, color: "blue" },
        { artist: "Kite Season", price: 2, color: "orange" },
      ],
      artist: "Arrowhead",
      bid: 2,
    },
    {
      title: "Last lot",
      done: [
        { artist: "Tidepool", price: 4, color: "orange" },
        { artist: "Velour", dropped: true },
        { artist: "Ghost Orchard", price: 3, color: "blue" },
        { artist: "Kite Season", price: 2, color: "orange" },
        { artist: "Arrowhead", price: 5, color: "blue" },
      ],
      artist: "Little Thunder",
      bid: 1,
    },
  ];
  const LOTS = 6; // 3 players + 3
  const ids: Record<string, string> = { blue: "p1", orange: "p2", green: "p3" };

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
    return { ...view, players };
  }
</script>

<div class="mx-auto grid max-w-md grid-cols-1 gap-10">
  {#each frames as f (f.title)}
    {@const now = f.done.length}
    {@const last = now === LOTS - 1}
    <div class="flex flex-col gap-3" data-frame>
      <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{f.title}</p>
      <Card.Root size="sm">
        <Card.Content class="flex flex-col gap-3">
          <!-- The round: its tier, and every lot in it. -->
          <div class="flex items-center justify-between">
            <span class="rounded-full bg-primary/12 px-2.5 py-0.5 text-sm font-bold text-primary"
              >Openers</span
            >
            <span
              class="font-mono text-sm font-semibold tabular-nums {last
                ? 'text-destructive'
                : 'text-muted-foreground'}">{now + 1}/{LOTS}</span
            >
          </div>
          <div class="grid grid-cols-6 gap-1">
            {#each { length: LOTS }, i (i)}
              {@const d = f.done[i]}
              {#if d}
                <div
                  class="flex h-12 flex-col justify-between rounded-md border bg-card p-1 {d.dropped
                    ? 'border-dashed opacity-50'
                    : ''}"
                  style:border-bottom={d.color ? `3px solid ${colorValue(d.color)}` : undefined}
                  title={d.artist}
                >
                  <span class="truncate text-[10px] leading-tight text-muted-foreground"
                    >{d.artist}</span
                  >
                  {#if d.dropped}
                    <XIcon class="size-3.5 self-center text-muted-foreground" />
                  {:else}
                    <span class="font-mono text-xs font-semibold tabular-nums">${d.price}</span>
                  {/if}
                </div>
              {:else if i === now}
                <div
                  class="flex h-12 flex-col justify-between rounded-md border-2 p-1 {last
                    ? 'border-destructive bg-destructive/10'
                    : 'border-primary bg-primary/10'}"
                >
                  <span class="truncate text-[10px] leading-tight font-semibold">{f.artist}</span>
                  <span
                    class="font-mono text-xs font-bold tabular-nums {last
                      ? 'text-destructive'
                      : 'text-primary'}">${f.bid}</span
                  >
                </div>
              {:else}
                <div class="h-12 rounded-md border border-dashed border-muted-foreground/30"></div>
              {/if}
            {/each}
          </div>

          <div class="flex items-center justify-between gap-3 border-t pt-3">
            <h2 class="text-3xl leading-tight font-bold tracking-tight">{f.artist}</h2>
            <p class="flex shrink-0 flex-col items-end">
              <span
                class="inline-flex items-start text-7xl leading-none font-black tracking-tighter text-primary tabular-nums"
                ><span class="mt-2 mr-0.5 text-4xl font-extrabold">$</span>{f.bid}</span
              >
              <span class="text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >High bid</span
              >
            </p>
          </div>
          <span
            class="inline-flex w-fit items-center gap-1.5 rounded-md border bg-secondary px-3 py-1.5 text-sm"
            ><PlayIcon class="size-3.5 fill-current" />Sample</span
          >
          <PlayerStrip view={viewAfter(f.done)} you={viewer} {colors} />
        </Card.Content>
      </Card.Root>
    </div>
  {/each}
</div>
