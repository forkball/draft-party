<script lang="ts">
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button, buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";

  let {
    code,
    drafting = false,
    disabled = false,
    deleteRoom,
    ondeleted,
  }: {
    code: string;
    /** Whether the draft has started, so deleting the room cancels it. */
    drafting?: boolean;
    disabled?: boolean;
    deleteRoom: () => Promise<void>;
    ondeleted: () => void;
  } = $props();

  let open = $state(false);
  let busy = $state(false);
  let error = $state("");

  const action = $derived(drafting ? "Cancel draft" : "Delete room");

  async function confirm() {
    busy = true;
    error = "";
    try {
      await deleteRoom();
    } catch (e) {
      error = errorMessage(e);
      return;
    } finally {
      busy = false;
      open = false;
    }
    ondeleted();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger
    class={buttonVariants({
      variant: "link",
      class: "self-center text-muted-foreground hover:text-destructive",
    })}
    disabled={disabled || busy}
  >
    {action}
  </Dialog.Trigger>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>
        {drafting ? `Cancel the draft in room ${code}?` : `Delete room ${code}?`}
      </Dialog.Title>
      <Dialog.Description>
        {#if drafting}
          The draft stops for everyone, and the room is deleted with every lineup so far. Nobody
          votes on it. This can't be undone.
        {:else}
          Everyone in the lobby is sent out, and the code stops working. This can't be undone.
        {/if}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close class={buttonVariants({ variant: "outline" })} disabled={busy}>
        {drafting ? "Keep drafting" : "Keep room"}
      </Dialog.Close>
      <Button variant="destructive" disabled={busy} onclick={confirm}>{action}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

{#if error}<ErrorAlert message={error} />{/if}
