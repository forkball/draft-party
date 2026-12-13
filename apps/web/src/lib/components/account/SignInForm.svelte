<script lang="ts">
  import {
    EMAIL_MAX_LENGTH,
    PASSWORD_MAX_LENGTH,
    type AuthResponse,
    type SignInRequest,
  } from "@draft/api";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";
  import { hydration } from "#lib/forms/hydration.svelte.ts";
  import { Submission } from "#lib/forms/submission.svelte.ts";

  let {
    signIn,
    onsignedin,
  }: {
    signIn: (body: SignInRequest) => Promise<AuthResponse>;
    onsignedin: (result: AuthResponse) => void;
  } = $props();

  const uid = $props.id();
  let login = $state("");
  let password = $state("");

  const hydrated = hydration();
  const submission = new Submission();
  const locked = $derived(submission.busy || !hydrated.done);

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    void submission.run(() => signIn({ login, password }), onsignedin);
  }
</script>

<form class="flex flex-col gap-4" {onsubmit}>
  <Field id="{uid}-login" label="Username or email">
    <Input
      id="{uid}-login"
      class="h-10"
      bind:value={login}
      required
      maxlength={EMAIL_MAX_LENGTH}
      autocomplete="username"
      autocapitalize="none"
      disabled={locked}
    />
  </Field>
  <Field id="{uid}-password" label="Password">
    <Input
      id="{uid}-password"
      class="h-10"
      type="password"
      bind:value={password}
      required
      maxlength={PASSWORD_MAX_LENGTH}
      autocomplete="current-password"
      disabled={locked}
    />
  </Field>
  {#if submission.error}<ErrorAlert message={submission.error} />{/if}
  <Button type="submit" size="lg" disabled={locked}
    >{submission.busy ? "Signing in…" : "Sign in"}</Button
  >
</form>
