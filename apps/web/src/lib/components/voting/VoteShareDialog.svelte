<script lang="ts">
  import {
    shortestWindowHours,
    VOTING_WINDOW_HOURS,
    type UpdateVotingRequest,
    type VotingView,
  } from "@draft/api";
  import Share2Icon from "@lucide/svelte/icons/share-2";
  import { errorMessage } from "#lib/errors.ts";
  import { AUDIENCE_CHOICES, AUDIENCE_HINTS } from "#lib/rooms/settings.ts";
  import { voteShareText } from "#lib/voting/share.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import NumberField from "../ui/NumberField.svelte";
  import ShareButton from "../ui/ShareButton.svelte";
  import { Button, buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";
  import * as RadioGroup from "../ui/radio-group/index.ts";
  import Field from "../ui/Field.svelte";

  let {
    code,
    voting,
    shareUrl,
    update,
    onchange,
    now,
  }: {
    code: string;
    voting: VotingView;
    shareUrl: string;
    /** Epoch milliseconds, from the vote page's clock. */
    now: number;
    update: (patch: UpdateVotingRequest) => Promise<VotingView>;
    onchange: (voting: VotingView) => void;
  } = $props();

  type Audience = VotingView["audience"];
  const uid = $props.id();

  let open = $state(false);
  let busy = $state(false);
  let failure = $state<unknown>(null);
  // Who can vote is saved as soon as it's picked, so the link is right to send at once.
  let saving = $state<Audience | null>(null);
  const shown = $derived(saving ?? voting.audience);

  /** Saves one change at a time, showing what failed. */
  async function save(patch: UpdateVotingRequest) {
    busy = true;
    failure = null;
    try {
      onchange(await update(patch));
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
      saving = null;
    }
  }

  function choose(next: Audience) {
    if (busy || next === voting.audience) return;
    saving = next;
    void save({ audience: next });
  }

  // The window is a number being typed, so it waits for Save rather than saving on every key.
  // svelte-ignore state_referenced_locally
  let windowHours = $state(voting.windowHours);
  // A window that has already run out can't be picked: ending voting is what End voting is for.
  const minHours = $derived(shortestWindowHours(Date.parse(voting.draftCompletedAt), now));
  const canSaveWindow = $derived(
    !busy &&
      windowHours !== voting.windowHours &&
      windowHours >= minHours &&
      windowHours <= VOTING_WINDOW_HOURS.max,
  );

  function saveWindow(event: SubmitEvent) {
    event.preventDefault();
    if (canSaveWindow) void save({ windowHours });
  }

  /** Opening the dialog starts from the current settings, with no old error. */
  function opened(value: boolean) {
    if (!value) return;
    failure = null;
    windowHours = voting.windowHours;
  }
</script>

<Dialog.Root bind:open onOpenChange={opened}>
  <Dialog.Trigger class={buttonVariants({ variant: "outline", class: "w-full" })}>
    <Share2Icon aria-hidden="true" />
    Share
  </Dialog.Trigger>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>Share the vote</Dialog.Title>
      <Dialog.Description>
        Choose who can vote and for how long, then send the link. You can change these until voting
        ends.
      </Dialog.Description>
    </Dialog.Header>

    <div class="flex flex-col gap-3">
      <p id="{uid}-audience" class="text-sm font-medium">Who can vote</p>
      <RadioGroup.Root
        value={shown}
        onValueChange={(v) => void choose(v as Audience)}
        disabled={busy}
        aria-labelledby="{uid}-audience"
      >
        {#each Object.entries(AUDIENCE_CHOICES) as [value, label] (value)}
          <Label
            for="{uid}-audience-{value}"
            class="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal has-data-checked:border-primary has-data-checked:bg-primary/5"
          >
            <RadioGroup.Item id="{uid}-audience-{value}" {value} class="mt-0.5" />
            <span class="flex flex-col gap-0.5">
              <span class="font-medium">{label}</span>
              <span class="text-sm text-muted-foreground">
                {AUDIENCE_HINTS[value as Audience]}
              </span>
            </span>
          </Label>
        {/each}
      </RadioGroup.Root>
    </div>

    <form class="flex flex-col gap-1.5" onsubmit={saveWindow}>
      <div class="flex items-end gap-2">
        <div class="min-w-0 flex-1">
          <NumberField
            label="Voting window"
            unit="hours"
            unitOne="hour"
            min={minHours}
            max={VOTING_WINDOW_HOURS.max}
            bind:value={windowHours}
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          class="h-10"
          disabled={!canSaveWindow}
          aria-label="Save voting window"
        >
          Save
        </Button>
      </div>
      <p class="text-sm text-muted-foreground">
        Counts from the end of the draft{minHours > 1 ? `, so at least ${minHours} hours` : ""}.
      </p>
    </form>
    <span class="sr-only" role="status">{busy ? "Saving…" : ""}</span>
    {#if failure}<ErrorAlert message={errorMessage(failure)} />{/if}

    <Field id="{uid}-url" label="Voting link">
      <div class="flex flex-wrap gap-2">
        <Input
          id="{uid}-url"
          readonly
          value={shareUrl}
          class="h-10 min-w-0 flex-1 basis-48"
          onfocus={(e) => e.currentTarget.select()}
        />
        <ShareButton
          {code}
          url={shareUrl}
          text={voteShareText(code, voting.audience)}
          label="Copy link"
          variant="default"
          compact
          class="h-10"
        />
      </div>
    </Field>

    <Dialog.Footer>
      <Dialog.Close class={buttonVariants({ variant: "outline" })}>Done</Dialog.Close>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
