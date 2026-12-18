<script lang="ts">
  import type { AuthResponse } from "@draft/api";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import NewPasswordField from "./NewPasswordField.svelte";
  import { Submission } from "#lib/forms/submission.svelte.ts";

  /** Chooses a new password with a reset link's token, which the page has already checked. */
  let {
    reset,
    onsignedin,
  }: {
    reset: (password: string) => Promise<AuthResponse>;
    onsignedin: (result: AuthResponse) => void;
  } = $props();

  let password = $state("");
  const submission = new Submission();

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    void submission.run(() => reset(password), onsignedin);
  }
</script>

<form class="flex flex-col gap-4" {onsubmit}>
  <NewPasswordField label="New password" bind:value={password} disabled={submission.busy} />
  {#if submission.error}<ErrorAlert message={submission.error} />{/if}
  <Button type="submit" size="lg" disabled={submission.busy}>
    {submission.busy ? "Saving…" : "Set password and sign in"}
  </Button>
</form>
