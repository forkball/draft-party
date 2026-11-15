<script lang="ts">
  import type { RoomSummary } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "./ErrorAlert.svelte";
  import RoomList from "./RoomList.svelte";

  let { title, empty, load }: { title: string; empty: string; load: () => Promise<RoomSummary[]> } =
    $props();

  // Started once: the home page is prerendered, so the list can only load in the browser.
  const rooms = $derived(load());
</script>

<section class="flex flex-col gap-2">
  <h2 class="text-lg font-semibold">{title}</h2>
  {#await rooms}
    <p class="text-sm text-muted-foreground">Loading…</p>
  {:then list}
    <RoomList rooms={list} {empty} />
  {:catch error}
    <ErrorAlert message={errorMessage(error)} />
  {/await}
</section>
