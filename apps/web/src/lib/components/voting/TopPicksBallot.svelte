<script lang="ts">
  import type { BallotLineup, ResultsEntry } from "@draft/api";
  import { placePoints, TOP_PICKS } from "@draft/game";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { SvelteSet } from "svelte/reactivity";
  import { ordinal, plural } from "#lib/format.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { Button } from "../ui/button/index.ts";
  import BallotRow from "./BallotRow.svelte";

  // A big room's ballot: tap your favourite lineups in order instead of ranking
  // them all. The rows stay where they are, so nothing jumps while you choose.
  let {
    picks = $bindable(),
    candidates,
    artistsOf = () => [],
  }: {
    /** The lineups picked so far, best first. Picking and unpicking update it. */
    picks: string[];
    /** The lineups to pick from: every lineup but your own. */
    candidates: BallotLineup[];
    /** A lineup's artists, as billed, so it can be judged right on the ballot. */
    artistsOf?: (playerId: string) => ResultsEntry[];
  } = $props();

  const uid = $props.id();
  const open = new SvelteSet<string>();
  let announcement = $state("");
  const full = $derived(picks.length >= TOP_PICKS);
  const left = $derived(TOP_PICKS - picks.length);

  function toggle(playerId: string) {
    if (open.has(playerId)) open.delete(playerId);
    else open.add(playerId);
  }

  /** Picks the lineup as the next place, or takes it off, moving the picks after it up. */
  function pick(lineup: BallotLineup) {
    const place = picks.indexOf(lineup.playerId);
    if (place !== -1) {
      picks = picks.filter((id) => id !== lineup.playerId);
      announcement = `${lineup.displayName} taken off your picks`;
    } else if (!full) {
      picks = [...picks, lineup.playerId];
      announcement = `${lineup.displayName} is your ${ordinal(picks.length)} pick`;
    }
  }
</script>

<div class="flex flex-col gap-3">
  <p class="text-sm text-muted-foreground" id="{uid}-hint">
    {#if full}
      Your top {TOP_PICKS} are in. Tap a pick to take it off.
    {:else}
      Tap your top {TOP_PICKS} in order, best first. {plural(left, "pick")} to go.
    {/if}
  </p>
  <ul class="flex flex-col gap-1.5" aria-label="Your top {TOP_PICKS}">
    {#each candidates as lineup (lineup.playerId)}
      {@const place = picks.indexOf(lineup.playerId)}
      {@const picked = place !== -1}
      <li
        class={cn(
          "flex flex-col rounded-lg border bg-card py-1 pr-1 pl-1 transition-colors",
          picked && "border-primary",
        )}
      >
        <BallotRow
          {lineup}
          artists={artistsOf(lineup.playerId)}
          points={picked ? plural(placePoints("top_picks", place, candidates.length), "pt") : ""}
          expanded={open.has(lineup.playerId)}
          ontoggle={() => toggle(lineup.playerId)}
          panelId="{uid}-{lineup.playerId}"
          slideMs={prefersReducedMotion() ? 0 : 200}
        >
          {#snippet lead()}
            <Button
              variant={picked ? "default" : "outline"}
              size="icon"
              class="size-9 shrink-0 rounded-full font-mono font-semibold tabular-nums"
              aria-pressed={picked}
              aria-label={picked
                ? `${lineup.displayName}, your ${ordinal(place + 1)} pick`
                : `Pick ${lineup.displayName}`}
              aria-describedby="{uid}-hint"
              disabled={!picked && full}
              onclick={() => pick(lineup)}
            >
              {#if picked}{place + 1}{:else}<PlusIcon class="size-4" />{/if}
            </Button>
          {/snippet}
        </BallotRow>
      </li>
    {/each}
  </ul>
</div>
<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
