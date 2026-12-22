<script lang="ts">
  import Volume2Icon from "@lucide/svelte/icons/volume-2";
  import VolumeXIcon from "@lucide/svelte/icons/volume-x";
  import { codeMessage } from "#lib/errors.ts";
  import type { DisplayPage } from "#lib/display/display.svelte.ts";
  import { colorsById } from "#lib/players/colors.ts";
  import { decadesLabel, genresLabel } from "#lib/rooms/settings.ts";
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
</script>

<!-- Captured, so it comes before the sound toggle's own click. -->
<svelte:window onclickcapture={() => page.pressed()} />

<div class="flex items-center justify-between gap-4">
  <h1 class="shrink-0 text-xl font-semibold">
    Draft Party <span class="text-muted-foreground">· Room {page.code}</span>
  </h1>
  {#if room && (stage === "lobby" || stage === "draft")}
    <!-- What the artists are drawn from. An API older than the web app sends no decades. -->
    <p
      class="line-clamp-2 min-w-0 flex-1 text-center text-lg font-medium"
      data-testid="room-filters"
    >
      <span class="sr-only">Drafting from </span>{genresLabel(room.settings.genres)}
      <span class="text-muted-foreground">·</span>
      {decadesLabel(room.settings.decades ?? [])}
    </p>
  {/if}
  <div class="flex shrink-0 items-center gap-4">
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
      <!-- Browsers only let a page play sound once someone has pressed something on it: until then this asks. -->
      <Button
        size="lg"
        variant={page.sound ? "outline" : "default"}
        aria-pressed={page.sound}
        onclick={() => page.toggleSound()}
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
