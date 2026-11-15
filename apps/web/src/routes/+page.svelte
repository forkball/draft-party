<script lang="ts">
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { rooms } from "#lib/api.ts";
  import CreateRoomForm from "#lib/components/CreateRoomForm.svelte";
  import JoinByCodeForm from "#lib/components/JoinByCodeForm.svelte";
  import RoomsSection from "#lib/components/RoomsSection.svelte";

  const openRoom = (code: string) => goto(resolve("/r/[code]", { code }));
</script>

<svelte:head>
  <title>Draft Party</title>
</svelte:head>

<header class="pt-4 pb-2">
  <h1 class="text-3xl leading-tight font-bold tracking-tight">Draft Party</h1>
  <p class="mt-2 text-muted-foreground">
    Run live auction drafts with your friends, then let people vote on who drafted best.
  </p>
</header>

<div class="flex flex-col gap-4">
  <CreateRoomForm
    create={(body) => rooms().create(body)}
    oncreated={(room) => openRoom(room.code)}
  />
  <JoinByCodeForm onjoin={openRoom} />
</div>

<!-- Prerendered without the lists: they belong to this browser's guest, so they load here. -->
{#if browser}
  <RoomsSection
    title="Your rooms"
    empty="You haven't joined any rooms yet."
    load={() => rooms().mine()}
  />
  <RoomsSection
    title="Open lobbies"
    empty="No public rooms are waiting for players right now."
    load={() => rooms().lobbies()}
  />
{/if}
