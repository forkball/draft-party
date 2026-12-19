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
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 flex-col items-start gap-1">
              <h2 class="text-3xl leading-tight font-bold tracking-tight">{f.artist}</h2>
              <span class="rounded-full bg-primary/12 px-2 py-0.5 text-xs font-bold text-primary"
                >Openers</span
              >
            </div>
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
          <!-- The round on one line: its tier, every lot in it, and how far in. -->
          <div class="flex items-center gap-2">
            <div class="flex flex-1 gap-1">
              {#each { length: LOTS }, i (i)}
                {@const d = f.done[i]}
                {#if d}
                  <span
                    class="flex h-6 flex-1 items-center justify-center rounded border bg-card font-mono text-[11px] font-semibold tabular-nums {d.dropped
                      ? 'border-dashed opacity-50'
                      : ''}"
                    style:border-bottom={d.color ? `3px solid ${colorValue(d.color)}` : undefined}
                    title={d.artist}
                  >
                    {#if d.dropped}<XIcon
                        class="size-3 text-muted-foreground"
                      />{:else}${d.price}{/if}
                  </span>
                {:else if i === now}
                  <span
                    class="flex h-6 flex-1 items-center justify-center rounded border-2 font-mono text-[11px] font-bold tabular-nums {last
                      ? 'border-destructive bg-destructive/10 text-destructive'
                      : 'border-primary bg-primary/10 text-primary'}">${f.bid}</span
                  >
                {:else}
                  <span class="h-6 flex-1 rounded border border-dashed border-muted-foreground/30"
                  ></span>
                {/if}
              {/each}
            </div>
            <span
              class="shrink-0 font-mono text-xs font-semibold tabular-nums {last
                ? 'text-destructive'
                : 'text-muted-foreground'}">{now + 1}/{LOTS}</span
            >
          </div>
        </Card.Content>
      </Card.Root>
    </div>
  {/each}
</div>
