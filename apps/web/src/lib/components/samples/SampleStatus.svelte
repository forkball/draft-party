<script lang="ts">
  import { SAMPLE_SITES } from "@draft/api";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { Button } from "../ui/button/index.ts";
  import ExternalLink from "../ui/ExternalLink.svelte";

  /** What the artist's sample is doing: the track playing, with credit to its site, or why not. */
  let {
    artistId,
    class: className,
    retry = false,
  }: {
    artistId: string;
    class?: string;
    /** Offers to try a failed sample again, where there's no play button to press instead. */
    retry?: boolean;
  } = $props();

  const playing = $derived(samplePlayer.current === artistId ? samplePlayer.sample : null);
  // An API from before iTunes sends no source: its samples are Deezer's.
  const site = $derived(playing ? (SAMPLE_SITES[playing.source] ?? SAMPLE_SITES.deezer) : null);
  const error = $derived(samplePlayer.error?.artistId === artistId ? samplePlayer.error : null);
</script>

{#if playing || error}
  <p class={cn("text-xs text-muted-foreground", className)} role="status">
    {#if playing}
      Playing <ExternalLink href={playing.trackUrl} label="on {site} (opens in a new tab)"
        >“{playing.track}”</ExternalLink
      > · from {site}
    {:else}
      {error?.message}
    {/if}
  </p>
{/if}
{#if retry && error && !error.final && !playing}
  <Button variant="outline" size="sm" onclick={() => samplePlayer.play(artistId)}>Try again</Button>
{/if}
