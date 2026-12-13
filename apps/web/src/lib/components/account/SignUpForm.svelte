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
  import { onMount } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";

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
  let busy = $state(false);
  let error = $state("");

  // The page is prerendered, and typing before it hydrates would be wiped, so
  // the fields stay off until then.
  let hydrated = $state(false);
  onMount(() => (hydrated = true));
  const locked = $derived(busy || !hydrated);

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = "";
    try {
      onsignedin(await signUp({ username, email, password }));
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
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
  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>
    {busy ? "Creating…" : "Create account"}
  </Button>
</form>
