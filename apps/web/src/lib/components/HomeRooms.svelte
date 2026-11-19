<script lang="ts">
  import type { RoomSummary } from "@draft/api";
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import RoomsSection from "./RoomsSection.svelte";

  let {
    loadMine,
    loadLobbies,
  }: {
    loadMine: () => Promise<RoomSummary[]>;
    loadLobbies: () => Promise<RoomSummary[]>;
  } = $props();

  // Both lists load at once and appear together, so the page doesn't jump as
  // each arrives. Settled rather than all-or-nothing: if one list fails, the
  // other still shows.
  const lists = $derived(Promise.allSettled([loadMine(), loadLobbies()]));
</script>

{#await lists}
  <div class="flex justify-center py-8" role="status">
    <LoaderCircleIcon class="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
    <span class="sr-only">Loading rooms…</span>
  </div>
{:then [mine, lobbies]}
  <RoomsSection title="Your rooms" empty="You're not in any rooms right now." result={mine} />
  <RoomsSection
    title="Open lobbies"
    empty="No public rooms are waiting for players right now."
    result={lobbies}
  />
{/await}
