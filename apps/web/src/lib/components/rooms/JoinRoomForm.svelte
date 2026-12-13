<script lang="ts">
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import type { RoomView } from "@draft/api";
  import { loadDisplayName, saveDisplayName } from "#lib/session/display-name.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { decadesLabel, genresLabel } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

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
  const summary = $derived([
    `${room.players.length} of ${room.maxPlayers} players`,
    genresLabel(room.settings.genres),
    // An API older than the web app (a preview against production) sends no decades.
    decadesLabel(room.settings.decades ?? []),
  ]);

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
      <!-- Just what decides whether to join: the rest is in "How the draft works" below,
           and in the lobby once they've joined. Each part stays whole when a phone wraps it. -->
      <Card.Description class="flex flex-wrap gap-x-1.5" data-testid="join-summary">
        {#each summary as part, i (i)}
          <span class="whitespace-nowrap">
            {#if i > 0}<span class="mr-1.5" aria-hidden="true">·</span>{/if}{part}
          </span>
        {/each}
      </Card.Description>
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
