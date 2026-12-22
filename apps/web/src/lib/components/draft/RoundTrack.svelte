<script lang="ts">
  import type { DraftArtists, DraftView, PlayerColor } from "@draft/api";
  import { tierLabel } from "@draft/festival";
  import { roundLength, roundTier, TIER_COUNT } from "@draft/game";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import XIcon from "@lucide/svelte/icons/x";
  import { untrack } from "svelte";
  import { slide } from "svelte/transition";
  import { money } from "#lib/format.ts";
  import { prefersReducedMotion } from "#lib/motion.ts";
  import { colorValue } from "#lib/players/colors.ts";
  import { Button } from "../ui/button/index.ts";

  let {
    view,
    artists,
    colors,
    startOpen = false,
  }: {
    view: DraftView;
    artists: DraftArtists;
    colors?: Readonly<Record<string, PlayerColor | null>>;
    /** Shows the round's lots from the start, where there's room for them, as on a shared display. */
    startOpen?: boolean;
  } = $props();

  const rounds = Array.from({ length: TIER_COUNT }, (_, index) => index);
  const tierOf = (index: number) => roundTier(view.settings.tierOrder, index);
  const length = $derived(roundLength(view.order.length));
  const results = $derived(view.round.results);
  // Lots that have come up in the round, counting the one up now.
  const count = $derived(results.length + (view.lot ? 1 : 0));

  /** Whether the round's lots show. Closed at first on a phone, so it costs no room until asked for. */
  let open = $state(untrack(() => startOpen));
  /** The lot whose artist shows, by round and place in it, so a new round starts with none. */
  let expanded = $state<{ round: number; lot: number } | null>(null);

  const artistName = (id: string) => artists[id]?.name ?? "Unknown artist";
  const playerName = (id: string) => view.players[id]?.name ?? "Someone";
</script>

<!-- The draft's rounds in running order: done, this one with its lots so far, and those to come. -->
<div class="flex flex-col gap-2">
  <div class="flex items-center gap-1">
    {#each rounds as index (index)}
      {#if index < view.round.index}
        <span
          class="flex h-6 flex-1 items-center justify-center rounded-full bg-muted-foreground/20"
          title={tierLabel(tierOf(index))}
          ><CheckIcon class="size-3 text-muted-foreground" /><span class="sr-only"
            >{tierLabel(tierOf(index))} round done</span
          ></span
        >
      {:else if index === view.round.index}
        <Button
          size="xs"
          class="flex-[3] rounded-full bg-primary/15 text-[11px] leading-none font-bold text-primary hover:bg-primary/25"
          aria-expanded={open}
          aria-label="{tierLabel(tierOf(index))} round, lot {count} of {length}"
          onclick={() => (open = !open)}
        >
          {tierLabel(tierOf(index))}
          <span class="font-semibold tabular-nums opacity-80">{count}/{length}</span>
          <ChevronDownIcon class="size-3.5 transition-transform {open ? 'rotate-180' : ''}" />
        </Button>
      {:else}
        <span
          class="h-6 flex-1 rounded-full border border-dashed border-muted-foreground/30"
          title={tierLabel(tierOf(index))}
        ></span>
      {/if}
    {/each}
  </div>
  {#if open}
    <!-- Scrolls sideways when the round outgrows the card; tap a lot for its artist. -->
    <div
      class="flex [scrollbar-width:none] gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] px-2"
      transition:slide={{ duration: prefersReducedMotion() ? 0 : 200 }}
      data-testid="round-lots"
      {@attach (el: HTMLElement) => {
        const current = el.querySelector<HTMLElement>("[data-current]");
        if (current) {
          el.scrollLeft =
            current.offsetLeft - el.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
        }
      }}
    >
      {#each { length }, i (i)}
        {@const result = results[i]}
        {#if result}
          {@const shown = expanded?.round === view.round.index && expanded.lot === i}
          <Button
            variant="outline"
            size="xs"
            class="h-7 min-w-10 rounded font-semibold tabular-nums {result.playerId
              ? ''
              : 'border-dashed opacity-50'}"
            style={result.playerId
              ? `border-bottom: 3px solid ${colorValue(colors?.[result.playerId] ?? null)}`
              : undefined}
            aria-expanded={shown}
            onclick={() => (expanded = shown ? null : { round: view.round.index, lot: i })}
          >
            {#if shown}<span class="whitespace-nowrap">{artistName(result.artistId)}</span>{/if}
            {#if result.playerId}
              <span class="font-mono">{money(result.price)}</span>
              <span class="sr-only">
                {#if !shown}{artistName(result.artistId)},{/if}
                {playerName(result.playerId)}</span
              >
            {:else}
              <XIcon class="size-3 text-muted-foreground" />
              <span class="sr-only"
                >{#if !shown}{artistName(result.artistId)},{/if} skipped</span
              >
            {/if}
          </Button>
        {:else if i === results.length && view.lot}
          <span
            data-current
            class="flex h-7 min-w-10 shrink-0 items-center justify-center rounded border-2 border-primary bg-primary/10 px-1.5 font-mono text-[11px] font-bold text-primary tabular-nums"
            >{view.lot.highBid ? money(view.lot.highBid.amount) : "–"}<span class="sr-only"
              >, up now</span
            ></span
          >
        {:else}
          <span
            class="h-7 min-w-10 shrink-0 rounded border border-dashed border-muted-foreground/30"
          ></span>
        {/if}
      {/each}
    </div>
  {/if}
</div>
