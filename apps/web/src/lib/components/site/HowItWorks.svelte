<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { tierLabel } from "@draft/festival";
  import { money, ordinal } from "#lib/format.ts";
  import { colorValue } from "#lib/players/colors.ts";
  import PlayerSwatch from "../players/PlayerSwatch.svelte";
  import Tile from "../ui/Tile.svelte";

  // A made-up game, only for the pictures: who bids, what they draft, how the vote goes.
  const bidders: PlayerColor[] = ["blue", "orange", "green"];
  const leader: PlayerColor = "orange";
  const poster = [
    { name: "Radiohead", size: "text-sm font-black" },
    { name: "Lana Del Rey", size: "text-[0.65rem] font-bold" },
    { name: "Portishead · M83", size: "text-[0.55rem] font-semibold" },
    { name: "King Krule · Ween", size: "text-[0.5rem] font-medium" },
  ];
  const standings: { color: PlayerColor; width: string }[] = [
    { color: "orange", width: "100%" },
    { color: "green", width: "70%" },
    { color: "blue", width: "45%" },
  ];

  const tile = "flex aspect-[4/5] flex-col overflow-hidden p-2.5";
</script>

<!-- Pictures of a game, for anyone who hasn't played: the captions say it all, so the
     pictures are hidden from screen readers. -->
<section aria-labelledby="how-it-works">
  <h2 id="how-it-works" class="sr-only">How it works</h2>
  <ol class="grid grid-cols-3 gap-3">
    <li class="flex flex-col gap-1.5">
      <Tile class="{tile} justify-between" aria-hidden="true">
        <div class="flex flex-col">
          <span class="text-xs leading-tight font-bold">Radiohead</span>
          <span class="text-[0.6rem] text-muted-foreground">{tierLabel(1)}</span>
        </div>
        <span class="text-3xl leading-none font-black tracking-tighter text-primary tabular-nums">
          {money(12)}
        </span>
        <div class="flex flex-col gap-1.5">
          <div class="h-1 overflow-hidden rounded-full bg-muted">
            <div class="countdown h-full rounded-full bg-primary"></div>
          </div>
          <div class="flex gap-1">
            {#each bidders as color (color)}
              <PlayerSwatch
                {color}
                class={color === leader
                  ? "ring-2 ring-foreground ring-offset-1 ring-offset-card"
                  : ""}
              />
            {/each}
          </div>
        </div>
      </Tile>
      <p class="text-xs leading-snug text-muted-foreground">
        <span class="font-medium text-foreground">Bid live</span> on artists, one at a time.
      </p>
    </li>

    <li class="flex flex-col gap-1.5">
      <Tile
        class="{tile} items-center justify-center gap-1 bg-linear-to-b from-primary/15 to-card text-center"
        aria-hidden="true"
      >
        <span class="text-[0.5rem] font-semibold tracking-[0.2em] text-primary uppercase">
          Your festival
        </span>
        {#each poster as line (line.name)}
          <span class="leading-tight {line.size}">{line.name}</span>
        {/each}
      </Tile>
      <p class="text-xs leading-snug text-muted-foreground">
        <span class="font-medium text-foreground">Build a lineup</span> on a shared budget.
      </p>
    </li>

    <li class="flex flex-col gap-1.5">
      <Tile class="{tile} justify-center gap-2" aria-hidden="true">
        {#each standings as { color, width }, index (color)}
          <div class="flex items-center gap-1.5">
            <span class="w-5 shrink-0 text-[0.6rem] text-muted-foreground tabular-nums">
              {ordinal(index + 1)}
            </span>
            <div class="h-3 flex-1">
              <div
                class="h-full rounded-sm"
                style:width
                style:background-color={colorValue(color)}
              ></div>
            </div>
          </div>
        {/each}
      </Tile>
      <p class="text-xs leading-snug text-muted-foreground">
        <span class="font-medium text-foreground">Vote</span> on who drafted best.
      </p>
    </li>
  </ol>
</section>

<style>
  /* The bidding countdown, running down and starting over as if a bid came in. */
  @media (prefers-reduced-motion: no-preference) {
    .countdown {
      animation: countdown 4s linear infinite;
    }
  }
  .countdown {
    width: 60%;
  }
  @keyframes countdown {
    from {
      width: 100%;
    }
    to {
      width: 0%;
    }
  }
</style>
