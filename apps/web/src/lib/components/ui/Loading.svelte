<script lang="ts">
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  /**
   * Stands in for content that's loading: a spinner, with `label` for screen
   * readers, or with `spinner={false}` the label as a line of text.
   */
  let { label = "Loading…", spinner = true }: { label?: string; spinner?: boolean } = $props();
</script>

{#if spinner}
  <div class="flex justify-center py-8" role="status">
    <LoaderCircleIcon class="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
    <span class="sr-only">{label}</span>
  </div>
{:else}
  <p class="text-muted-foreground" role="status">{label}</p>
{/if}
