<script lang="ts">
  import { ROOM_CODE_LENGTH, RoomCodeSchema } from "@draft/api";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import { Button } from "../ui/button/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let { onjoin }: { onjoin: (code: string) => void } = $props();

  let code = $state("");
  let error = $state("");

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

<form class="flex flex-col gap-4" onsubmit={submit}>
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
  <Button type="submit" size="lg">Join</Button>
</form>
