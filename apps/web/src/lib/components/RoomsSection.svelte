<script lang="ts">
  import type { RoomSummary } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import RoomList from "./RoomList.svelte";

  let { title, empty, load }: { title: string; empty: string; load: () => Promise<RoomSummary[]> } =
    $props();

  // Started once: the home page is prerendered, so the list can only load in the browser.
  const rooms = $derived(load());
</script>

<section>
  <h2>{title}</h2>
  {#await rooms}
    <p class="muted">Loading…</p>
  {:then list}
    <RoomList rooms={list} {empty} />
  {:catch error}
    <p class="error" role="alert">{errorMessage(error)}</p>
  {/await}
</section>
