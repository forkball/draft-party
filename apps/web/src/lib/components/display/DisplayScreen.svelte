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
  import DisplayDraft from "./DisplayDraft.svelte";
  import DisplayLobby from "./DisplayLobby.svelte";
  import DisplayVoting from "./DisplayVoting.svelte";

  /** A room on a shared screen, such as a TV: the lobby, then the draft, then the vote. */
  let {
    page,
    joinUrl,
    voteUrl,
    voteApi,
  }: {
    page: DisplayPage;
    /** Where players join the room on their phones. */
    joinUrl: string;
    /** Where they vote. */
    voteUrl: string;
    voteApi: () => VoteApi;
  } = $props();

  const { live, room, draft, stage } = $derived(page);

  function toggleSound() {
    page.sound = !page.sound;
    if (!page.sound) samplePlayer.stop();
  }
</script>

<div class="flex items-center justify-between gap-4">
  <h1 class="text-xl font-semibold">
    Draft Party <span class="text-muted-foreground">· Room {page.code}</span>
  </h1>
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
  <DisplayLobby {room} {joinUrl} />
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
