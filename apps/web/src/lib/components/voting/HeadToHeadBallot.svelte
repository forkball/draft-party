<script lang="ts">
  import type { BallotLineup, ResultsEntry } from "@draft/api";
  import { SvelteSet } from "svelte/reactivity";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";
  import BallotRow from "./BallotRow.svelte";

  // Two lineups side by side on the ballot, open in full, since judging them is
  // the whole vote. The crowd picks one; a player sees their opponent's and their
  // own, to decide whether to concede.
  let {
    pick = $bindable(),
    candidates,
    yours = null,
    artistsOf = () => [],
  }: {
    /** The crowd's pick: empty until one is chosen. */
    pick: string;
    /** The lineups to pick from: both for the crowd, a player's opponent for a player. */
    candidates: BallotLineup[];
    /** A player's own lineup, shown after their opponent's. `null` for the crowd. */
    yours?: BallotLineup | null;
    /** A lineup's artists, as billed. */
    artistsOf?: (playerId: string) => ResultsEntry[];
  } = $props();

  const uid = $props.id();
  const shown = $derived(yours ? [...candidates, yours] : candidates);
  // Open from the start: with two lineups, there's room to see both in full.
  // svelte-ignore state_referenced_locally
  const open = new SvelteSet<string>(
    [...candidates, ...(yours ? [yours] : [])].map((l) => l.playerId),
  );

  function toggle(playerId: string) {
    if (open.has(playerId)) open.delete(playerId);
    else open.add(playerId);
  }
</script>

{#snippet rows(withRadio: boolean)}
  {#each shown as lineup (lineup.playerId)}
    {@const mine = lineup.playerId === yours?.playerId}
    <li
      class={cn(
        "flex flex-col rounded-lg border bg-card py-1 pr-1 pl-1 transition-colors",
        mine && "border-dashed bg-muted/60",
        withRadio && pick === lineup.playerId && "border-primary",
      )}
    >
      <BallotRow
        {lineup}
        yours={mine}
        artists={artistsOf(lineup.playerId)}
        points=""
        expanded={open.has(lineup.playerId)}
        ontoggle={() => toggle(lineup.playerId)}
        panelId="{uid}-{lineup.playerId}"
        slideMs={prefersReducedMotion() ? 0 : 200}
      >
        {#snippet lead()}
          {#if withRadio}
            <span class="flex size-9 shrink-0 items-center justify-center">
              <RadioGroup.Item value={lineup.playerId} aria-label={lineup.displayName} />
            </span>
          {/if}
        {/snippet}
      </BallotRow>
    </li>
  {/each}
{/snippet}

{#if yours}
  <ul class="flex flex-col gap-1.5" aria-label="The two lineups">
    {@render rows(false)}
  </ul>
{:else}
  <RadioGroup.Root bind:value={pick} aria-label="The better lineup">
    <ul class="flex flex-col gap-1.5">
      {@render rows(true)}
    </ul>
  </RadioGroup.Root>
{/if}
