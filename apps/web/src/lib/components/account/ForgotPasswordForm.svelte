<script lang="ts">
  import type { ForgotPasswordRequest } from "@draft/api";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import LoginField from "./LoginField.svelte";
  import { hydration } from "#lib/forms/hydration.svelte.ts";
  import { Submission } from "#lib/forms/submission.svelte.ts";

  let {
    send,
    onsent,
  }: {
    send: (body: ForgotPasswordRequest) => Promise<void>;
    onsent: () => void;
  } = $props();

  let login = $state("");

  const hydrated = hydration();
  const submission = new Submission();
  const locked = $derived(submission.busy || !hydrated.done);

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    void submission.run(() => send({ login }), onsent);
  }
</script>

<form class="flex flex-col gap-4" {onsubmit}>
  <LoginField bind:value={login} disabled={locked} />
  {#if submission.error}<ErrorAlert message={submission.error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>
    {submission.busy ? "Sending…" : "Email me a link"}
  </Button>
</form>
