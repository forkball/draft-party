<script lang="ts">
  import type { Snippet } from "svelte";
  import type { BallotLineup, ResultsEntry } from "@draft/api";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { slide } from "svelte/transition";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import LineupArtists from "../lineups/LineupArtists.svelte";
  import LineupTitle from "../lineups/LineupTitle.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import { Button } from "../ui/button/index.ts";

  // One lineup on a ballot: what places it (`lead`), if anything, its name and artists at a
  // glance, and what its place is worth. The rest of the row opens the lineup, so
  // its artists can be judged in full.
  let {
    lineup,
    artists,
    yours = false,
    points,
    expanded,
    ontoggle,
    panelId,
    slideMs,
    lead,
  }: {
    lineup: BallotLineup;
    /** Its artists, as billed. */
    artists: ResultsEntry[];
    /** Your own lineup. */
    yours?: boolean;
    /** What its place is worth, such as "3 pts". Empty for a lineup not placed yet. */
    points: string;
    expanded: boolean;
    ontoggle: () => void;
    /** The id of the panel with its artists, for `aria-controls`. */
    panelId: string;
    /** How long the panel takes to slide open or shut. */
    slideMs: number;
    /** What places the lineup on the ballot: a drag handle, a pick button or a radio. None to only show it. */
    lead?: Snippet;
  } = $props();
</script>

{#snippet summary(names: ResultsEntry[])}
  <span class="flex min-w-0 flex-1 flex-col">
    <span class="flex items-center gap-2 text-base font-medium">
      <LineupTitle
        displayName={lineup.displayName}
        lineupName={lineup.lineupName}
        color={lineup.color}
      />
      {#if yours}<Badge variant="outline">You</Badge>{/if}
    </span>
    {#if names.length > 0}
      <span class="truncate text-xs text-muted-foreground">
        {names.map((entry) => entry.name).join(" · ")}
      </span>
    {/if}
  </span>
  <span class="shrink-0 text-xs text-muted-foreground tabular-nums">{points}</span>
{/snippet}

<div class="flex items-center gap-1.5">
  {@render lead?.()}
  {#if artists.length > 0}
    <Button
      variant="ghost"
      class="h-auto min-w-0 flex-1 justify-start gap-2 py-1 pr-2 pl-1 text-left font-normal whitespace-normal"
      aria-expanded={expanded}
      aria-controls={panelId}
      onclick={ontoggle}
    >
      {@render summary(expanded ? [] : artists)}
      <ChevronDownIcon
        class={cn("text-muted-foreground transition-transform", expanded && "rotate-180")}
      />
    </Button>
  {:else}
    <span class="flex min-w-0 flex-1 items-center gap-2 py-1 pr-2 pl-1">
      {@render summary([])}
    </span>
  {/if}
</div>
{#if expanded}
  <div id={panelId} class="px-3 pt-2 pb-2" transition:slide={{ duration: slideMs }}>
    <LineupArtists lineup={artists} label="{lineup.displayName}'s artists" />
  </div>
{/if}
