<script lang="ts">
  import {
    EMAIL_MAX_LENGTH,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    USERNAME_HINT,
    USERNAME_PATTERN,
    type AuthResponse,
    type SignUpRequest,
  } from "@draft/api";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";
  import { hydration } from "#lib/forms/hydration.svelte.ts";
  import { Submission } from "#lib/forms/submission.svelte.ts";

  let {
    signUp,
    onsignedin,
  }: {
    signUp: (body: SignUpRequest) => Promise<AuthResponse>;
    onsignedin: (result: AuthResponse) => void;
  } = $props();

  const uid = $props.id();
  let username = $state("");
  let email = $state("");
  let password = $state("");

  const hydrated = hydration();
  const submission = new Submission();
  const locked = $derived(submission.busy || !hydrated.done);

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    void submission.run(() => signUp({ username, email, password }), onsignedin);
  }
</script>

<form class="flex flex-col gap-4" {onsubmit}>
  <Field id="{uid}-username" label="Username">
    <Input
      id="{uid}-username"
      class="h-10"
      bind:value={username}
      required
      pattern={USERNAME_PATTERN}
      autocomplete="username"
      autocapitalize="none"
      aria-describedby="{uid}-username-hint"
      disabled={locked}
    />
    <p id="{uid}-username-hint" class="text-sm text-muted-foreground">{USERNAME_HINT}.</p>
  </Field>
  <Field id="{uid}-email" label="Email">
    <Input
      id="{uid}-email"
      class="h-10"
      type="email"
      bind:value={email}
      required
      maxlength={EMAIL_MAX_LENGTH}
      autocomplete="email"
      aria-describedby="{uid}-email-hint"
      disabled={locked}
    />
    <p id="{uid}-email-hint" class="text-sm text-muted-foreground">
      You can sign in with it instead of your username.
    </p>
  </Field>
  <Field id="{uid}-password" label="Password">
    <Input
      id="{uid}-password"
      class="h-10"
      type="password"
      bind:value={password}
      required
      minlength={PASSWORD_MIN_LENGTH}
      maxlength={PASSWORD_MAX_LENGTH}
      autocomplete="new-password"
      aria-describedby="{uid}-password-hint"
      disabled={locked}
    />
    <p id="{uid}-password-hint" class="text-sm text-muted-foreground">
      At least {PASSWORD_MIN_LENGTH} characters. There's no way to reset it yet, so keep it somewhere
      safe.
    </p>
  </Field>
  {#if submission.error}<ErrorAlert message={submission.error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>
    {submission.busy ? "Creating…" : "Create account"}
  </Button>
</form>
