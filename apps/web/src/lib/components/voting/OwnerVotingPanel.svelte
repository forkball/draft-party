<script lang="ts">
  import type { UpdateVotingRequest, VotingView } from "@draft/api";
  import CircleStopIcon from "@lucide/svelte/icons/circle-stop";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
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
    now,
  }: {
    code: string;
    voting: VotingView;
    shareUrl: string;
    update: (patch: UpdateVotingRequest) => Promise<VotingView>;
    close: () => Promise<VotingView>;
    onchange: (voting: VotingView) => void;
    /** Epoch milliseconds, from the vote page's clock. */
    now: number;
  } = $props();

  const uid = $props.id();

  // One row of buttons under the owner's own vote, each opening a dialog: sharing
  // (with who can vote, and for how long), and ending voting early.
  let confirmingClose = $state(false);
  let busy = $state(false);
  let failure = $state<unknown>(null);

  /** Opening the dialog starts with no old error. */
  function opened(open: boolean) {
    if (open) failure = null;
  }

  async function run(action: () => Promise<VotingView>) {
    busy = true;
    failure = null;
    try {
      onchange(await action());
      confirmingClose = false;
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
    }
  }
</script>

<section aria-labelledby="{uid}-heading" class="flex flex-col gap-2">
  <h2
    id="{uid}-heading"
    class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
  >
    Owner controls
  </h2>
  <!-- Matching buttons in one row, at every width. -->
  <div class="grid grid-cols-2 gap-2">
    <VoteShareDialog {code} {voting} {shareUrl} {update} {onchange} {now} />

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
