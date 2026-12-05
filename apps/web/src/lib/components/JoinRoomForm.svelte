<script lang="ts">
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import type { RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/session/display-name.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { settingsBrief } from "#lib/rooms/settings.ts";
  import ErrorAlert from "./ErrorAlert.svelte";
  import { Button } from "./ui/button/index.ts";
  import * as Card from "./ui/card/index.ts";
  import { Input } from "./ui/input/index.ts";
  import { Label } from "./ui/label/index.ts";

  let {
    room,
    join,
    onjoined,
  }: {
    room: RoomView;
    join: (displayName: string) => Promise<RoomView>;
    onjoined: (room: RoomView) => void;
  } = $props();

  let displayName = $state(loadDisplayName());
  let busy = $state(false);
  let error = $state("");

  const full = $derived(room.players.length >= room.maxPlayers);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      saveDisplayName(displayName);
      onjoined(await join(displayName));
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<Card.Root>
  <form class="contents" onsubmit={submit} aria-labelledby="join-room-heading">
    <Card.Header>
      <Card.Title><h2 id="join-room-heading">Join this room</h2></Card.Title>
      <Card.Description>
        {room.players.length} of {room.maxPlayers} players:
        {room.players.map((p) => p.displayName).join(", ")}
      </Card.Description>
      <!-- The rest is in "How the draft works" below, and in the lobby once they've joined.
           Each item stays on one line, so a phone wraps the list between them. -->
      <ul
        class="flex flex-wrap gap-x-1.5 text-sm"
        aria-label="Settings"
        data-testid="settings-brief"
      >
        {#each settingsBrief(room.settings) as item, i (item)}
          <li class="whitespace-nowrap">
            {#if i > 0}<span class="mr-1.5 text-muted-foreground" aria-hidden="true">·</span
              >{/if}{item}
          </li>
        {/each}
      </ul>
    </Card.Header>
    <Card.Content class="gap-4">
      {#if full}
        <ErrorAlert message="This room is full." />
      {:else}
        <div class="flex flex-col gap-1.5">
          <Label for="join-room-name">Your name</Label>
          <Input
            id="join-room-name"
            class="h-10"
            bind:value={displayName}
            required
            maxlength={DISPLAY_NAME_MAX}
            autocomplete="nickname"
          />
        </div>
        {#if error}<ErrorAlert message={error} />{/if}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Joining…" : "Join"}</Button>
      {/if}
    </Card.Content>
  </form>
</Card.Root>
