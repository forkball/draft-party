<script lang="ts">
  import { samplePlayer, type SamplePlayer } from "#lib/samples/player.svelte.ts";
  import { Button } from "../ui/button/index.ts";

  let {
    artistId,
    name,
    player = samplePlayer,
    labelled = false,
  }: {
    artistId: string;
    name: string;
    player?: SamplePlayer;
    /** Says "Sample" beside the icon, where there's room and the icon alone would be missed. */
    labelled?: boolean;
  } = $props();

  const active = $derived(player.current === artistId);
</script>

<!-- Inline icons rather than Lucide's: the lineups render on the server, where those break. -->
<Button
  variant={labelled ? "outline" : "ghost"}
  size={labelled ? "sm" : "icon-sm"}
  class="shrink-0"
  aria-label={active ? `Stop the sample of ${name}` : `Play a sample of ${name}`}
  onclick={() => player.toggle(artistId)}
>
  <svg viewBox="0 0 24 24" class="size-4" fill="currentColor" aria-hidden="true">
    {#if active && !player.playing}
      <circle
        cx="12"
        cy="12"
        r="8"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-dasharray="36 50"
        class="origin-center animate-spin"
      />
    {:else if active}
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    {:else}
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    {/if}
  </svg>
  {#if labelled}{active ? "Stop" : "Sample"}{/if}
</Button>
