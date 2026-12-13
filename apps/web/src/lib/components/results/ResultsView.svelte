<script lang="ts">
  import type { ResultsResponse } from "@draft/api";
  import { resolve } from "$app/paths";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import DraftSettings from "../rooms/DraftSettings.svelte";
  import Lineups from "../lineups/Lineups.svelte";
  import PageHeading from "../ui/PageHeading.svelte";
  import Loading from "../ui/Loading.svelte";

  let {
    code,
    access,
    results: loaded,
    load,
  }: {
    code: string;
    /** See `ResultsAccess` in the page's server load. */
    access: "public" | "players_only" | "not_finished";
    /** What the server loaded, or `null` if it couldn't. */
    results: ResultsResponse | null;
    /**
     * Loads the lineups with this browser's guest token: for players-only rooms,
     * and for players to see the names the server's copy hides while voting is open.
     */
    load: () => Promise<ResultsResponse>;
  } = $props();

  let fetched = $state<ResultsResponse | null>(null);
  let failure = $state<unknown>(null);
  const results = $derived(fetched ?? loaded);

  $effect(() => {
    if (access !== "players_only" && !loaded?.anonymous) return;
    let current = true;
    fetched = null;
    failure = null;
    load().then(
      (value) => current && (fetched = value),
      // With the server's copy to fall back on, a failure only means no names.
      (error: unknown) => current && !loaded && (failure = error),
    );
    return () => (current = false);
  });
</script>

<PageHeading>Lineups for room {code}</PageHeading>

{#if access === "not_finished"}
  <p>The lineups are ready once the draft ends.</p>
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if failure}
  <ErrorAlert message={errorMessage(failure)} />
  <p><a href={resolve("/r/[code]", { code })}>Back to the room</a></p>
{:else if !results}
  <Loading label="Loading the lineups…" spinner={false} />
{:else}
  <DraftSettings genres={results.genres} decades={results.decades} budget={results.budget} />
  {#if results.status === "voting"}
    <p>
      Voting is open. <a href={resolve("/vote/[code]", { code })}>Vote on the lineups</a>
    </p>
  {/if}
  <Lineups players={results.players} />
{/if}
