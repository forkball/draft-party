<script lang="ts">
  import { SAMPLE_SITES } from "@draft/api";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import ExternalLink from "../ui/ExternalLink.svelte";

  /** What the artist's sample is doing: the track playing, with credit to its site, or why not. */
  let { artistId, class: className }: { artistId: string; class?: string } = $props();

  const playing = $derived(samplePlayer.current === artistId ? samplePlayer.sample : null);
  // An API from before iTunes sends no source: its samples are Deezer's.
  const site = $derived(playing ? (SAMPLE_SITES[playing.source] ?? SAMPLE_SITES.deezer) : null);
  const failed = $derived(
    samplePlayer.error?.artistId === artistId ? samplePlayer.error.message : null,
  );
</script>

{#if playing || failed}
  <p class={cn("text-xs text-muted-foreground", className)} role="status">
    {#if playing}
      Playing <ExternalLink href={playing.trackUrl} label="on {site} (opens in a new tab)"
        >“{playing.track}”</ExternalLink
      > · from {site}
    {:else}
      {failed}
    {/if}
  </p>
{/if}
