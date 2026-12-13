<script lang="ts">
  import type { RoomSummary } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import RoomList from "./RoomList.svelte";

  let {
    title,
    empty,
    result,
  }: { title: string; empty: string; result: PromiseSettledResult<RoomSummary[]> } = $props();
</script>

<section class="flex flex-col gap-2">
  <h2 class="text-lg font-semibold">{title}</h2>
  {#if result.status === "fulfilled"}
    <RoomList rooms={result.value} {empty} />
  {:else}
    <ErrorAlert message={errorMessage(result.reason)} />
  {/if}
</section>
