<script lang="ts">
  import { LineupNameSchema, type NameLineupResponse } from "@draft/api";
  import { LINEUP_NAME_MAX } from "@draft/game";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import Field from "../ui/Field.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";

  // A player names their festival once the draft is over. Optional: an empty field clears it.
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
  let saved = $state(false);
  let error = $state("");

  const unchanged = $derived(value.trim() === (name ?? ""));

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    const typed = value.trim();
    const parsed = typed ? LineupNameSchema.safeParse(typed) : null;
    if (parsed && !parsed.success) {
      error = "That name has characters it can't show. Try another.";
      return;
    }
    busy = true;
    saved = false;
    error = "";
    try {
      const named = await save(parsed ? parsed.data : null);
      value = named.lineupName ?? "";
      saved = true;
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = false;
    }
  }
</script>

<form class="flex flex-col gap-3" {onsubmit}>
  <Field id="{uid}-name" label="Name your festival">
    <div class="flex gap-2">
      <Input
        id="{uid}-name"
        class="h-10"
        bind:value
        maxlength={LINEUP_NAME_MAX}
        placeholder="Optional"
        autocomplete="off"
        disabled={busy}
        oninput={() => (saved = false)}
      />
      <Button type="submit" class="h-10" disabled={busy || unchanged}>Save</Button>
    </div>
  </Field>
  <p class="text-sm text-muted-foreground">
    Voters see it over your lineup, even while players' names are hidden. You can change it until
    voting closes.
    {#if saved}<span role="status" class="font-medium text-foreground">Saved.</span>{/if}
  </p>
  {#if error}<ErrorAlert message={error} />{/if}
</form>
