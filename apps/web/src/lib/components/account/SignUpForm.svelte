<script lang="ts">
  import {
    PASSWORD_MIN_LENGTH,
    USERNAME_HINT,
    type AuthResponse,
    type SignUpRequest,
  } from "@draft/api";
  import { onMount } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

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
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-username">Username</Label>
    <Input
      id="{uid}-username"
      class="h-10"
      bind:value={username}
      required
      minlength={3}
      maxlength={16}
      pattern={"[A-Za-z0-9._\\-]{3,16}"}
      autocomplete="username"
      autocapitalize="none"
      aria-describedby="{uid}-username-hint"
      disabled={locked}
    />
    <p id="{uid}-username-hint" class="text-sm text-muted-foreground">{USERNAME_HINT}.</p>
  </div>
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-email">Email</Label>
    <Input
      id="{uid}-email"
      class="h-10"
      type="email"
      bind:value={email}
      required
      maxlength={254}
      autocomplete="email"
      aria-describedby="{uid}-email-hint"
      disabled={locked}
    />
    <p id="{uid}-email-hint" class="text-sm text-muted-foreground">
      You can sign in with it instead of your username. We don't send email yet.
    </p>
  </div>
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-password">Password</Label>
    <Input
      id="{uid}-password"
      class="h-10"
      type="password"
      bind:value={password}
      required
      minlength={PASSWORD_MIN_LENGTH}
      maxlength={200}
      autocomplete="new-password"
      aria-describedby="{uid}-password-hint"
      disabled={locked}
    />
    <p id="{uid}-password-hint" class="text-sm text-muted-foreground">
      At least {PASSWORD_MIN_LENGTH} characters. There's no way to reset it yet, so keep it somewhere
      safe.
    </p>
  </div>
  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>
    {busy ? "Creating…" : "Create account"}
  </Button>
</form>
