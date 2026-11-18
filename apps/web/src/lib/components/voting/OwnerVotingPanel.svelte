<script lang="ts">
  import type { UpdateVotingRequest, VotingView } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import { AUDIENCE_OPTIONS } from "#lib/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import NumberField from "../NumberField.svelte";
  import ShareButton from "../ShareButton.svelte";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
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

  // svelte-ignore state_referenced_locally
  let audience = $state<Audience>(voting.audience);
  // svelte-ignore state_referenced_locally
  let windowHours = $state(voting.windowHours);
  let confirmingClose = $state(false);
  let busy = $state(false);
  let failure = $state<unknown>(null);

  const changed = $derived(audience !== voting.audience || windowHours !== voting.windowHours);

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

  function save(event: SubmitEvent) {
    event.preventDefault();
    const patch: UpdateVotingRequest = {};
    if (audience !== voting.audience) patch.audience = audience;
    if (windowHours !== voting.windowHours) patch.windowHours = windowHours;
    void run(() => update(patch));
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Voting controls</h2></Card.Title>
    <Card.Description>Only you, the room owner, see this.</Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-col gap-4">
    <form class="flex flex-col gap-4" onsubmit={save}>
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
      <p class="text-xs text-muted-foreground">
        The window counts from the end of the draft. A shorter one that has already passed ends
        voting at once.
      </p>
      <Button type="submit" variant="secondary" disabled={busy || !changed}
        >Save voting settings</Button
      >
    </form>

    <div class="flex flex-wrap items-center gap-2">
      <ShareButton {code} url={shareUrl} />
    </div>

    {#if confirmingClose}
      <div
        class="flex flex-col gap-3 rounded-lg bg-muted p-3"
        role="group"
        aria-label="Close voting"
      >
        <p class="text-sm">
          Close voting now? Nobody can vote after this, and everyone sees the results.
        </p>
        <div class="grid grid-cols-2 gap-3">
          <Button variant="secondary" disabled={busy} onclick={() => (confirmingClose = false)}>
            Keep it open
          </Button>
          <Button variant="destructive" disabled={busy} onclick={() => run(close)}
            >Close voting</Button
          >
        </div>
      </div>
    {:else}
      <Button variant="outline" disabled={busy} onclick={() => (confirmingClose = true)}>
        Close voting early
      </Button>
    {/if}

    {#if failure}<ErrorAlert message={errorMessage(failure)} />{/if}
  </Card.Content>
</Card.Root>
