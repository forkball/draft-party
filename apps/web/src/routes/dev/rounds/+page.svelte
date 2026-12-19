<script lang="ts">
  // Throwaway mockup of the round visuals: today's draft screen plus one round bar.
  import { SCENARIOS, ARTISTS, viewOf, FIXTURE_T0 } from "#lib/fixtures/draft.ts";
  import LotCard from "#lib/components/draft/LotCard.svelte";
  import PlayerStrip from "#lib/components/draft/PlayerStrip.svelte";

  const { build, viewer } = SCENARIOS.Bidding;
  const view = viewOf(build(FIXTURE_T0).state, viewer);
  const lot = view.lot!;
  const LOTS = 6; // 3 players + 3

  const frames = [
    { title: "Mid round", current: 2 },
    { title: "Running out", current: 4 },
    { title: "Last lot", current: 5 },
  ];
</script>

<div class="mx-auto grid max-w-md grid-cols-1 gap-10">
  {#each frames as f (f.title)}
    {@const last = f.current === LOTS - 1}
    <div class="flex flex-col gap-3" data-frame>
      <p class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{f.title}</p>
      <LotCard {lot} artist={ARTISTS[lot.artistId]} players={view.players} you={viewer}>
        <!-- The round: one segment a lot. Done, now, to come. -->
        <div class="flex gap-1" aria-hidden="true">
          {#each { length: LOTS }, i (i)}
            <span
              class="h-1.5 flex-1 rounded-full {i < f.current
                ? 'bg-muted-foreground/60'
                : i === f.current
                  ? last
                    ? 'bg-destructive'
                    : 'bg-primary'
                  : 'bg-muted-foreground/15'}"
            ></span>
          {/each}
        </div>
        <PlayerStrip {view} you={viewer} />
      </LotCard>
    </div>
  {/each}
</div>
