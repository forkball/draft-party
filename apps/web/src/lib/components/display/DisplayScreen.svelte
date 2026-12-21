<script lang="ts">
  import Volume2Icon from "@lucide/svelte/icons/volume-2";
  import VolumeXIcon from "@lucide/svelte/icons/volume-x";
  import { codeMessage } from "#lib/errors.ts";
  import type { DisplayPage } from "#lib/display/display.svelte.ts";
  import { colorsById } from "#lib/players/colors.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import type { VoteApi } from "#lib/voting/ballot.ts";
  import { Button } from "../ui/button/index.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import Loading from "../ui/Loading.svelte";
  import type { RoomSettingsPatch, RoomView } from "@draft/api";
  import DisplayDraft from "./DisplayDraft.svelte";
  import DeleteRoomButton from "../rooms/DeleteRoomButton.svelte";
  import DisplayHostControls from "./DisplayHostControls.svelte";
  import DisplayLobby from "./DisplayLobby.svelte";
  import DisplayVoting from "./DisplayVoting.svelte";

  /** A room on a shared screen, such as a TV: the lobby, then the draft, then the vote. */
  let {
    page,
    joinUrl,
    voteUrl,
    voteApi,
    host,
  }: {
    page: DisplayPage;
    /** Where players join the room on their phones. */
    joinUrl: string;
    /** Where they vote. */
    voteUrl: string;
    voteApi: () => VoteApi;
    /** What the owner's controls call, when they host from this display. */
    host: {
      updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
      deleteRoom: () => Promise<void>;
      ondeleted: () => void;
    };
  } = $props();

  const { live, room, draft, stage } = $derived(page);

  const showHostControls = $derived(
    page.hosting && (stage === "lobby" || (stage === "draft" && draft?.view.phase !== "complete")),
  );

  function toggleSound() {
    page.sound = !page.sound;
    if (!page.sound) samplePlayer.stop();
  }
</script>

<div class="flex items-center justify-between gap-4">
  <h1 class="text-xl font-semibold">
    Draft Party <span class="text-muted-foreground">· Room {page.code}</span>
  </h1>
  <div class="flex items-center gap-4">
    <!-- Out of the way of the lobby's start button and the draft's lineups. -->
    {#if showHostControls && room}
      <DeleteRoomButton
        code={room.code}
        drafting={stage === "draft"}
        deleteRoom={host.deleteRoom}
        ondeleted={host.ondeleted}
      />
    {/if}
    {#if stage === "lobby" || stage === "draft"}
      <!-- Browsers only let a page play sound once someone has pressed something on it. -->
      <Button
        size="lg"
        variant={page.sound ? "outline" : "default"}
        aria-pressed={page.sound}
        onclick={toggleSound}
      >
        {#if page.sound}<Volume2Icon /> Sound on{:else}<VolumeXIcon /> Turn on the sound{/if}
      </Button>
    {/if}
  </div>
</div>

{#if live?.status === "reconnecting"}
  <p role="status" class="rounded-lg bg-muted px-3 py-2 text-center">Reconnecting…</p>
{/if}

{#if stage === "deleted"}
  <p class="text-2xl">This room has been deleted.</p>
{:else if stage === "failed"}
  <ErrorAlert message={codeMessage(live?.failure ?? "internal_error")} />
{:else if stage === "no_display"}
  <p class="text-2xl">
    This room is drafting without a shared display. Follow the draft on your phones.
  </p>
{:else if stage === "lobby" && room}
  <DisplayLobby {room} {joinUrl} hosting={page.hosting} />
{:else if stage === "draft" && room && draft && live}
  <DisplayDraft
    view={draft.view}
    artists={draft.artists}
    serverOffset={live.serverOffset}
    bids={page.bids}
    announcement={live.feedback?.announcements.at(-1)}
    colors={colorsById(room.players)}
    sound={page.sound}
  />
{:else if stage === "voting"}
  <DisplayVoting api={voteApi()} {voteUrl} />
{:else}
  <Loading label="Connecting to the room…" spinner={false} />
{/if}

{#if showHostControls && stage === "lobby" && room && live}
  <DisplayHostControls
    {room}
    start={live.status === "live" ? () => live.start() : undefined}
    updateSettings={host.updateSettings}
  />
{/if}
