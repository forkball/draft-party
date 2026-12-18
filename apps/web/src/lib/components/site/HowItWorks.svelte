<script lang="ts">
  import type { PlayerColor } from "@draft/api";
  import { money } from "#lib/format.ts";
  import { colorValue } from "#lib/players/colors.ts";
  import Tile from "../ui/Tile.svelte";

  // A made-up game, only for the pictures: one idea each, so the strip stays calm.
  const poster = [
    { name: "Radiohead", size: "text-sm font-black" },
    { name: "Lana Del Rey", size: "text-[0.65rem] font-semibold text-muted-foreground" },
    { name: "Portishead", size: "text-[0.65rem] font-semibold text-muted-foreground" },
  ];
  const standings: { color: PlayerColor; width: string }[] = [
    { color: "orange", width: "100%" },
    { color: "green", width: "70%" },
    { color: "blue", width: "45%" },
  ];

  const tile = "flex aspect-[4/3] flex-col items-center justify-center overflow-hidden px-4 py-3";
  const caption = "text-center text-sm font-medium";
</script>

<!-- Pictures of a game, for anyone who hasn't played: the captions carry the meaning, so
     the pictures are hidden from screen readers. -->
<section aria-labelledby="how-it-works" class="py-2">
  <h2 id="how-it-works" class="sr-only">How it works</h2>
  <ol class="grid grid-cols-3 gap-3">
    <li class="flex flex-col gap-2">
      <Tile class="{tile} gap-2" aria-hidden="true">
        <span class="text-3xl leading-none font-black tracking-tighter text-primary tabular-nums">
          {money(12)}
        </span>
        <div class="h-1 w-full overflow-hidden rounded-full bg-muted">
          <div class="countdown h-full rounded-full bg-primary"></div>
        </div>
      </Tile>
      <p class={caption}>Bid live</p>
    </li>

    <li class="flex flex-col gap-2">
      <Tile
        class="{tile} gap-0.5 bg-linear-to-b from-primary/15 to-card text-center"
        aria-hidden="true"
      >
        {#each poster as line (line.name)}
          <span class="leading-tight {line.size}">{line.name}</span>
        {/each}
      </Tile>
      <p class={caption}>Build a lineup</p>
    </li>

    <li class="flex flex-col gap-2">
      <Tile class="{tile} items-stretch gap-2" aria-hidden="true">
        {#each standings as { color, width } (color)}
          <div
            class="h-2.5 rounded-full"
            style:width
            style:background-color={colorValue(color)}
          ></div>
        {/each}
      </Tile>
      <p class={caption}>Vote</p>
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
