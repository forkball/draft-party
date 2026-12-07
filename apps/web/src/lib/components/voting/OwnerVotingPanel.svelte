<script lang="ts">
  import type { UpdateVotingRequest, VotingView } from "@draft/api";
  import CircleStopIcon from "@lucide/svelte/icons/circle-stop";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import { errorMessage } from "#lib/errors.ts";
  import { PLAYERS_ONLY_EARLY_END } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import NumberField from "../NumberField.svelte";
  import { Button, buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";
  import VoteShareDialog from "./VoteShareDialog.svelte";

  let {
    code,
    voting,
    shareUrl,
    update,
    close,
    onchange,
  }: {
    code: string;
    voting: VotingView;
    shareUrl: string;
    update: (patch: UpdateVotingRequest) => Promise<VotingView>;
    close: () => Promise<VotingView>;
    onchange: (voting: VotingView) => void;
  } = $props();

  const uid = $props.id();

  // One row of buttons under the owner's own vote. Sharing (with who can vote),
  // the window and ending voting early each open in a dialog.
  let editing = $state(false);
  let confirmingClose = $state(false);
  // svelte-ignore state_referenced_locally
  let windowHours = $state(voting.windowHours);
  let busy = $state(false);
  let failure = $state<unknown>(null);

  const changed = $derived(windowHours !== voting.windowHours);

  /** Opening a dialog starts from the current settings, with no old error. */
  function opened(open: boolean) {
    if (!open) return;
    windowHours = voting.windowHours;
    failure = null;
  }

  async function run(action: () => Promise<VotingView>) {
    busy = true;
    failure = null;
    try {
      onchange(await action());
      editing = false;
      confirmingClose = false;
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
    }
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    void run(() => update({ windowHours }));
  }
</script>

<section aria-labelledby="{uid}-heading" class="flex flex-col gap-2">
  <h2
    id="{uid}-heading"
    class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
  >
    Owner controls
  </h2>
  <!-- Three matching buttons in one row, at every width. -->
  <div class="grid grid-cols-3 gap-2">
    <VoteShareDialog {code} {voting} {shareUrl} {update} {onchange} />

    <Dialog.Root bind:open={editing} onOpenChange={opened}>
      <Dialog.Trigger class={buttonVariants({ variant: "outline", class: "w-full" })}>
        <SlidersHorizontalIcon aria-hidden="true" />
        Settings
      </Dialog.Trigger>
      <Dialog.Content>
        <form class="flex flex-col gap-4" onsubmit={save}>
          <Dialog.Header>
            <Dialog.Title>Voting settings</Dialog.Title>
            <Dialog.Description>
              The window counts from the end of the draft. A shorter one that has already passed
              ends voting at once.
              {#if voting.audience === "players"}{PLAYERS_ONLY_EARLY_END}{/if}
            </Dialog.Description>
          </Dialog.Header>
          <fieldset disabled={busy}>
            <legend class="sr-only">Voting settings</legend>
            <NumberField
              label="Voting window"
              unit="hours"
              min={1}
              max={168}
              bind:value={windowHours}
            />
          </fieldset>
          {#if failure}<ErrorAlert message={errorMessage(failure)} />{/if}
          <Dialog.Footer>
            <Dialog.Close class={buttonVariants({ variant: "outline" })} disabled={busy}>
              Cancel
            </Dialog.Close>
            <Button type="submit" disabled={busy || !changed}>Save voting settings</Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog.Root>

    <Dialog.Root bind:open={confirmingClose} onOpenChange={opened}>
      <Dialog.Trigger class={buttonVariants({ variant: "outline", class: "w-full" })}>
        <CircleStopIcon aria-hidden="true" />
        End voting
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Header>
          <Dialog.Title>End voting now?</Dialog.Title>
          <Dialog.Description>
            Nobody can vote after this, and everyone sees the results. This can't be undone.
          </Dialog.Description>
        </Dialog.Header>
        {#if failure}<ErrorAlert message={errorMessage(failure)} />{/if}
        <Dialog.Footer>
          <Dialog.Close class={buttonVariants({ variant: "outline" })} disabled={busy}>
            Keep it open
          </Dialog.Close>
          <Button variant="destructive" disabled={busy} onclick={() => run(close)}>
            End voting now
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  </div>
</section>
