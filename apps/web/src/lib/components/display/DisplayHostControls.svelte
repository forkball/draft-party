<script lang="ts">
  import type { RoomSettingsPatch, RoomView } from "@draft/api";
  import RoomSettingsForm from "../rooms/RoomSettingsForm.svelte";
  import StartDraftButton from "../rooms/StartDraftButton.svelte";
  import { buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";

  /**
   * The owner's lobby controls on a display they host from, without a seat: starting the draft
   * and the settings. Deleting the room sits in the display's header.
   */
  let {
    room,
    start,
    updateSettings,
  }: {
    room: RoomView;
    /** Missing until the live connection is up. */
    start?: () => Promise<void>;
    updateSettings: (patch: RoomSettingsPatch) => Promise<RoomView>;
  } = $props();
</script>

<section aria-label="Host controls" class="flex flex-wrap items-center justify-center gap-6">
  <div class="flex flex-col items-center gap-1">
    <StartDraftButton {room} {start} large />
  </div>
  <Dialog.Root>
    <Dialog.Trigger
      class={buttonVariants({ size: "lg", variant: "outline", class: "h-16 px-10 text-2xl" })}
    >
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
</section>
