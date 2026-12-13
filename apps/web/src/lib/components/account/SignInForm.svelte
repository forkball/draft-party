<script lang="ts">
  import {
    EMAIL_MAX_LENGTH,
    PASSWORD_MAX_LENGTH,
    type AuthResponse,
    type SignInRequest,
  } from "@draft/api";
  import { onMount } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import Field from "../ui/Field.svelte";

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
      onsignedin(await signIn({ login, password }));
    } catch (e) {
      error = errorMessage(e);
      busy = false;
    }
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
  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>{busy ? "Signing in…" : "Sign in"}</Button>
</form>
