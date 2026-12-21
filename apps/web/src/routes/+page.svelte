<script lang="ts">
  import { onMount } from "svelte";
  import type { RoomView } from "@draft/api";
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { rooms, voting } from "#lib/api/endpoints.ts";
  import CreateRoomForm from "#lib/components/rooms/CreateRoomForm.svelte";
  import JoinByCodeForm from "#lib/components/rooms/JoinByCodeForm.svelte";
  import HomeRooms from "#lib/components/rooms/HomeRooms.svelte";
  import { accountState } from "#lib/session/account.svelte.ts";
  import PageMeta from "#lib/components/site/PageMeta.svelte";
  import SiteMenu from "#lib/components/site/SiteMenu.svelte";
  import { buttonVariants } from "#lib/components/ui/button/index.ts";
  import * as Dialog from "#lib/components/ui/dialog/index.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";
  import { roomFilters } from "#lib/rooms/filters.svelte.ts";

  const openRoom = (code: string) => goto(resolve("/r/[code]", { code }));
  // A room created on the shared screen is hosted from its display.
  const openCreated = (room: RoomView) =>
    room.you?.joined === false
      ? goto(resolve("/r/[code]/display", { code: room.code }))
      : openRoom(room.code);

  // The page is prerendered, and a dialog can only open once it hydrates.
  // Until then the buttons are off, rather than doing nothing when tapped.
  let ready = $state(false);
  // Bumped on signing out from the menu: the lists belong to the old player, so they reload.
  let signOuts = $state(0);
  onMount(() => {
    ready = true;
    // Early, so the create dialog's genres are counted by the time its settings open.
    void roomFilters.load();
  });
</script>

<PageMeta title="Draft Party" />

<header class="pt-4 pb-2">
  <div class="flex items-center justify-between gap-4">
    <PageHeading class="text-3xl leading-tight">Draft Party</PageHeading>
    <nav aria-label="Site" class="-mr-2">
      <SiteMenu
        account={accountState.account}
        loaded={accountState.loaded}
        signOut={async () => {
          await accountState.signOut();
          signOuts++;
        }}
      />
    </nav>
  </div>
  <p class="mt-2 text-muted-foreground">
    Run live auction drafts with your friends, then let people vote on who drafted best.
  </p>
</header>

<div class="grid grid-cols-2 gap-3">
  <Dialog.Root>
    <Dialog.Trigger class={buttonVariants({ size: "lg" })} disabled={!ready}>
      Create a room
    </Dialog.Trigger>
    <!-- Opened, the settings make this one tall, so it scrolls on short screens. -->
    <Dialog.Content class="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <Dialog.Header>
        <Dialog.Title>Create a room</Dialog.Title>
        <Dialog.Description>
          You can change the settings in the lobby until the draft starts.
        </Dialog.Description>
      </Dialog.Header>
      <CreateRoomForm create={(body) => rooms().create(body)} oncreated={openCreated} />
    </Dialog.Content>
  </Dialog.Root>

  <Dialog.Root>
    <Dialog.Trigger class={buttonVariants({ size: "lg", variant: "outline" })} disabled={!ready}>
      Join a room
    </Dialog.Trigger>
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>Join a room</Dialog.Title>
        <Dialog.Description>Enter the code the room owner shared with you.</Dialog.Description>
      </Dialog.Header>
      <JoinByCodeForm onjoin={openRoom} />
    </Dialog.Content>
  </Dialog.Root>
</div>

<!-- Prerendered without the lists: they belong to this browser's guest, so they load here. -->
{#if browser}
  {#key signOuts}
    <HomeRooms
      loadMine={() => rooms().mine()}
      loadResults={() => voting().finished()}
      loadLobbies={() => rooms().lobbies()}
    />
  {/key}
{/if}
