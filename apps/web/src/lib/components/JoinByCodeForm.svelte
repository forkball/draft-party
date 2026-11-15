<script lang="ts">
  import { onMount } from "svelte";
  import { ROOM_CODE_LENGTH, RoomCodeSchema } from "@draft/api";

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

<form class="card" onsubmit={submit} aria-labelledby="join-heading">
  <h2 id="join-heading">Join a room</h2>
  <fieldset disabled={!ready}>
    <label>
      Room code
      <input
        bind:value={code}
        required
        autocapitalize="characters"
        autocomplete="off"
        spellcheck="false"
        maxlength={ROOM_CODE_LENGTH + 4}
        class="code-input"
      />
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit">Join</button>
  </fieldset>
</form>
