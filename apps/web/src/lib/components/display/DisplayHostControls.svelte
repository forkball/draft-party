<script lang="ts">
  import type { RoomSettingsPatch, RoomView } from "@draft/api";
  import DeleteRoomButton from "../rooms/DeleteRoomButton.svelte";
  import RoomSettingsForm from "../rooms/RoomSettingsForm.svelte";
  import StartDraftButton from "../rooms/StartDraftButton.svelte";
  import { buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";

  /**
   * The owner's controls on a display they host from, without a seat: in the lobby, starting
   * the draft, the settings and deleting the room; during the draft, cancelling it.
   */
  let {
    room,
    drafting,
    start,
    updateSettings,
    deleteRoom,
    ondeleted,
  }: {
    room: RoomView;
    /** The draft is running, so deleting the room cancels it. */
    drafting: boolean;
    /** Missing until the live connection is up. */
    start?: () => Promise<void>;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
    deleteRoom: () => Promise<void>;
    ondeleted: () => void;
  } = $props();
</script>

<section aria-label="Host controls" class="flex flex-wrap items-center justify-center gap-6">
  {#if !drafting}
    <div class="flex flex-col items-center gap-1">
      <StartDraftButton {room} {start} large />
    </div>
    <Dialog.Root>
      <Dialog.Trigger class={buttonVariants({ size: "lg", variant: "outline" })}>
        Settings
      </Dialog.Trigger>
      <!-- Wide, as a TV has room across more than down. It still scrolls on short screens. -->
      <Dialog.Content
        class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[min(56rem,calc(100%-2rem))]"
      >
        <Dialog.Header>
          <Dialog.Title>Room settings</Dialog.Title>
          <Dialog.Description>
            A change clears everyone's ready, so they agree to the new settings.
          </Dialog.Description>
        </Dialog.Header>
        <RoomSettingsForm {room} {updateSettings} hosted wide />
      </Dialog.Content>
    </Dialog.Root>
  {/if}
  <DeleteRoomButton code={room.code} {drafting} {deleteRoom} {ondeleted} />
</section>
