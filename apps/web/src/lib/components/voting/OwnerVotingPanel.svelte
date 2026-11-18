<script lang="ts">
  import type { UpdateVotingRequest, VotingView } from "@draft/api";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import { errorMessage } from "#lib/errors.ts";
  import { AUDIENCE_OPTIONS } from "#lib/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import NumberField from "../NumberField.svelte";
  import ShareButton from "../ShareButton.svelte";
  import { Button, buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";
  import { Label } from "../ui/label/index.ts";
  import * as Select from "../ui/select/index.ts";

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

  type Audience = VotingView["audience"];
  const uid = $props.id();

  // One row on the page, so the owner's own vote stays at the top. The settings
  // and closing early each open in a dialog.
  let editing = $state(false);
  let confirmingClose = $state(false);
  // svelte-ignore state_referenced_locally
  let audience = $state<Audience>(voting.audience);
  // svelte-ignore state_referenced_locally
  let windowHours = $state(voting.windowHours);
  let busy = $state(false);
  let failure = $state<unknown>(null);

  const changed = $derived(audience !== voting.audience || windowHours !== voting.windowHours);

  /** Opening a dialog starts from the current settings, with no old error. */
  function opened(open: boolean) {
    if (!open) return;
    audience = voting.audience;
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
    const patch: UpdateVotingRequest = {};
    if (audience !== voting.audience) patch.audience = audience;
    if (windowHours !== voting.windowHours) patch.windowHours = windowHours;
    void run(() => update(patch));
  }
</script>

<section
  aria-label="Owner controls"
  class="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2 pl-3"
>
  <p class="mr-auto text-sm text-muted-foreground">You're the owner</p>
  <ShareButton {code} url={shareUrl} />

  <Dialog.Root bind:open={editing} onOpenChange={opened}>
    <Dialog.Trigger class={buttonVariants({ variant: "outline" })}>
      <SlidersHorizontalIcon aria-hidden="true" />
      Voting settings
    </Dialog.Trigger>
    <Dialog.Content>
      <form class="flex flex-col gap-4" onsubmit={save}>
        <Dialog.Header>
          <Dialog.Title>Voting settings</Dialog.Title>
          <Dialog.Description>
            The window counts from the end of the draft. A shorter one that has already passed ends
            voting at once.
          </Dialog.Description>
        </Dialog.Header>
        <fieldset class="grid grid-cols-2 gap-3" disabled={busy}>
          <legend class="sr-only">Voting settings</legend>
          <div class="flex min-w-0 flex-col gap-1.5">
            <Label for="{uid}-audience" class="block truncate leading-normal">Who can vote</Label>
            <Select.Root
              type="single"
              disabled={busy}
              bind:value={() => audience, (v) => (audience = v as Audience)}
            >
              <Select.Trigger id="{uid}-audience" class="w-full data-[size=default]:h-10">
                {AUDIENCE_OPTIONS[audience]}
              </Select.Trigger>
              <Select.Content>
                {#each Object.entries(AUDIENCE_OPTIONS) as [value, label] (value)}
                  <Select.Item {value} {label} />
                {/each}
              </Select.Content>
            </Select.Root>
          </div>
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
    <Dialog.Trigger class={buttonVariants({ variant: "ghost", class: "text-muted-foreground" })}>
      Close voting early
    </Dialog.Trigger>
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>Close voting now?</Dialog.Title>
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
          Close voting
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
</section>
