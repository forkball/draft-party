<script lang="ts">
  import { DISPLAY_NAME_MAX } from "@draft/game";
  import type { AccountView } from "@draft/api";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    account,
    save,
    signOut,
  }: {
    account: AccountView;
    /** `null` clears the name. */
    save: (displayName: string | null) => Promise<void>;
    signOut: () => Promise<void>;
  } = $props();

  const uid = $props.id();
  // svelte-ignore state_referenced_locally
  let displayName = $state(account.displayName ?? "");
  let busy = $state(false);
  let saved = $state(false);
  let error = $state("");

  async function run(action: () => Promise<void>) {
    busy = true;
    saved = false;
    error = "";
    try {
      await action();
      return true;
    } catch (e) {
      error = errorMessage(e);
      return false;
    } finally {
      busy = false;
    }
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    saved = await run(() => save(displayName.trim() || null));
  }
</script>

<p>
  Signed in as <strong class="[overflow-wrap:anywhere]">{account.username}</strong>
  <span class="text-muted-foreground [overflow-wrap:anywhere]">({account.email})</span>. Your rooms
  follow you to any device you sign in on.
</p>

<form class="flex flex-col gap-4" {onsubmit}>
  <div class="flex flex-col gap-1.5">
    <Label for="{uid}-name">Your name</Label>
    <Input
      id="{uid}-name"
      class="h-10"
      bind:value={displayName}
      maxlength={DISPLAY_NAME_MAX}
      autocomplete="nickname"
      disabled={busy}
      oninput={() => (saved = false)}
    />
    <p class="text-sm text-muted-foreground">Filled in for you when you create or join a room.</p>
  </div>
  {#if error}<ErrorAlert message={error} />{/if}
  <div class="flex flex-wrap items-center gap-3">
    <Button type="submit" disabled={busy}>Save</Button>
    {#if saved}<span role="status" class="text-sm text-muted-foreground">Saved</span>{/if}
  </div>
</form>

<div class="flex flex-col gap-2 border-t pt-4">
  <p class="text-sm text-muted-foreground">
    Signing out turns this device back into a new guest. Your account keeps your rooms.
  </p>
  <Button variant="outline" class="self-start" disabled={busy} onclick={() => run(signOut)}>
    Sign out
  </Button>
</div>
