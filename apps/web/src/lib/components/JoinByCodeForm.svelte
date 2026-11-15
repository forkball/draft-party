<script lang="ts">
  import { onMount } from "svelte";
  import { ROOM_CODE_LENGTH, RoomCodeSchema } from "@draft/api";
  import ErrorAlert from "./ErrorAlert.svelte";
  import { Button } from "./ui/button/index.ts";
  import * as Card from "./ui/card/index.ts";
  import { Input } from "./ui/input/index.ts";
  import { Label } from "./ui/label/index.ts";

  let { onjoin }: { onjoin: (code: string) => void } = $props();

  let code = $state("");
  let error = $state("");
  // The home page is prerendered. Until it hydrates, typing would be wiped and
  // a submit would be the browser's own, reloading the page.
  let ready = $state(false);
  onMount(() => (ready = true));

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const result = RoomCodeSchema.safeParse(code);
    if (!result.success) {
      error = `A room code is ${ROOM_CODE_LENGTH} letters and numbers, like K7MPQ2.`;
      return;
    }
    error = "";
    onjoin(result.data);
  }
</script>

<Card.Root>
  <form class="contents" onsubmit={submit} aria-labelledby="join-heading">
    <Card.Header>
      <Card.Title><h2 id="join-heading">Join a room</h2></Card.Title>
    </Card.Header>
    <Card.Content>
      <fieldset class="flex min-w-0 flex-col gap-4" disabled={!ready}>
        <div class="flex flex-col gap-1.5">
          <Label for="join-code">Room code</Label>
          <Input
            id="join-code"
            class="h-10 font-mono tracking-[0.15em] uppercase"
            bind:value={code}
            required
            autocapitalize="characters"
            autocomplete="off"
            spellcheck="false"
            maxlength={ROOM_CODE_LENGTH + 4}
          />
        </div>
        {#if error}<ErrorAlert message={error} />{/if}
        <Button type="submit" size="lg" variant="secondary">Join</Button>
      </fieldset>
    </Card.Content>
  </form>
</Card.Root>
