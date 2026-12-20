<script lang="ts">
  import { LineupNameSchema, type NameLineupResponse } from "@draft/api";
  import { LINEUP_NAME_MAX } from "@draft/game";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import Field from "../ui/Field.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";

  // A player names their festival between the draft and the vote. Optional: Skip, or an empty
  // field, saves no name. Either way they're done, and voting opens once everyone is.
  let {
    name,
    save,
  }: {
    /** The name it has now. */
    name: string | null;
    /** `null` clears the name. */
    save: (lineupName: string | null) => Promise<NameLineupResponse>;
  } = $props();

  const uid = $props.id();
  // svelte-ignore state_referenced_locally
  let value = $state(name ?? "");
  let busy = $state(false);
  /** What the last save did, for the status line. */
  let done = $state<"saved" | "skipped" | null>(null);
  let error = $state("");

  /** What the last save stored, so Save waits for a change. */
  let savedValue = $state<string | null>(null);

  async function send(lineupName: string | null) {
    busy = true;
    done = null;
    error = "";
    try {
      const named = await save(lineupName);
      value = savedValue = named.lineupName ?? "";
      done = named.lineupName ? "saved" : "skipped";
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    const typed = value.trim();
    const parsed = typed ? LineupNameSchema.safeParse(typed) : null;
    if (parsed && !parsed.success) {
      error = "That name has characters it can't show. Try another.";
      return;
    }
    void send(parsed ? parsed.data : null);
  }
</script>

<form class="flex flex-col gap-3" {onsubmit}>
  <Field id="{uid}-name" label="Festival name">
    <div class="flex gap-2">
      <Input
        id="{uid}-name"
        class="h-10"
        bind:value
        maxlength={LINEUP_NAME_MAX}
        placeholder="Optional"
        autocomplete="off"
        disabled={busy}
        oninput={() => (done = null)}
      />
      <Button type="submit" class="h-10" disabled={busy || value.trim() === savedValue}>Save</Button
      >
    </div>
  </Field>
  <p class="text-sm text-muted-foreground">
    Voters see it over your lineup, even while players' names are hidden. It's fixed once voting
    opens.
  </p>
  {#if done}
    <p role="status" class="text-sm">
      <span class="font-medium">{done === "saved" ? "Saved." : "Skipped."}</span>
      Voting opens once everyone's done. You can still change it until then.
    </p>
  {:else}
    <Button variant="outline" class="self-start" disabled={busy} onclick={() => send(null)}>
      Skip
    </Button>
  {/if}
  {#if error}<ErrorAlert message={error} />{/if}
</form>
