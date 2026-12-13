<script lang="ts">
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import ExternalLink from "../ui/ExternalLink.svelte";

  /** What the artist's sample is doing: the track playing, with credit to Deezer, or why not. */
  let { artistId, class: className }: { artistId: string; class?: string } = $props();

  const playing = $derived(samplePlayer.current === artistId ? samplePlayer.sample : null);
  const failed = $derived(
    samplePlayer.error?.artistId === artistId ? samplePlayer.error.message : null,
  );
</script>

{#if playing || failed}
  <p class={cn("text-xs text-muted-foreground", className)} role="status">
    {#if playing}
      Playing <ExternalLink href={playing.trackUrl} label="on Deezer (opens in a new tab)"
        >“{playing.track}”</ExternalLink
      > · from Deezer
    {:else}
      {failed}
    {/if}
  </p>
{/if}
