<script lang="ts">
  import type { AuthResponse, SignInRequest } from "@draft/api";
  import { onMount } from "svelte";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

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
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-login">Username or email</Label>
    <Input
      id="{uid}-login"
      class="h-10"
      bind:value={login}
      required
      maxlength={254}
      autocomplete="username"
      autocapitalize="none"
      disabled={locked}
    />
  </div>
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-password">Password</Label>
    <Input
      id="{uid}-password"
      class="h-10"
      type="password"
      bind:value={password}
      required
      maxlength={200}
      autocomplete="current-password"
      disabled={locked}
    />
  </div>
  {#if error}<ErrorAlert message={error} />{/if}
  <Button type="submit" size="lg" disabled={locked}>{busy ? "Signing in…" : "Sign in"}</Button>
</form>
