<script lang="ts">
  import type { FinishedRoomSummary, RoomSummary } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import FinishedRoomList from "./FinishedRoomList.svelte";
  import RoomsSection from "./RoomsSection.svelte";
  import Loading from "../ui/Loading.svelte";

  let {
    loadMine,
    loadResults,
    loadLobbies,
  }: {
    loadMine: () => Promise<RoomSummary[]>;
    loadResults: () => Promise<FinishedRoomSummary[]>;
    loadLobbies: () => Promise<RoomSummary[]>;
  } = $props();

  // The lists load at once and appear together, so the page doesn't jump as
  // each arrives. Settled rather than all-or-nothing: if one list fails, the
  // others still show.
  const lists = $derived(Promise.allSettled([loadMine(), loadResults(), loadLobbies()]));
</script>

{#await lists}
  <Loading label="Loading rooms…" />
{:then [mine, results, lobbies]}
  <RoomsSection title="Your rooms" empty="You're not in any rooms right now." result={mine} />
  <!-- Only when there's something to show: most visits have no recent results. -->
  {#if results.status === "rejected" || results.value.length > 0}
    <section class="flex flex-col gap-2">
      <h2 class="text-lg font-semibold">Recent results</h2>
      {#if results.status === "fulfilled"}
        <FinishedRoomList rooms={results.value} />
      {:else}
        <ErrorAlert message={errorMessage(results.reason)} />
      {/if}
    </section>
  {/if}
  <RoomsSection
    title="Open lobbies"
    empty="No public rooms are waiting for players right now."
    result={lobbies}
  />
{/await}
