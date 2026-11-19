<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { artists } from "#lib/api.ts";
  import SuggestionForm from "#lib/components/artists/SuggestionForm.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  // From an artist, it's most likely about their tier. Without one, about someone missing.
  const artistId = $derived(page.params.artist ?? "");

  let sent = $state(false);
  // A new form each time, so "Suggest another" starts clean.
  let round = $state(0);
</script>

<svelte:head>
  <title>Suggest a change · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">Suggest a change</h1>

{#if sent}
  <div class="flex flex-col gap-4" role="status">
    <p>Thanks! We read every suggestion, and the catalog gets updated by hand.</p>
    <div class="flex flex-wrap gap-3">
      <button
        type="button"
        class={buttonVariants()}
        onclick={() => {
          sent = false;
          round++;
        }}
      >
        Suggest another
      </button>
      <a href={resolve("/festival/artists")} class={buttonVariants({ variant: "outline" })}>
        Back to the artists
      </a>
    </div>
  </div>
{:else}
  <p class="text-muted-foreground">
    Tiers come from a ranking of the whole catalog, so moving one artist up nudges others down.
  </p>
  {#key `${artistId}:${round}`}
    <SuggestionForm
      artists={data.artists}
      kind={artistId ? "tier" : "add"}
      {artistId}
      submit={(body) => artists().suggest(body)}
      onsubmitted={() => (sent = true)}
    />
  {/key}
{/if}
