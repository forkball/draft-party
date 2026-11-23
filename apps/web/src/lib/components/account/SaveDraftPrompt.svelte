<script lang="ts">
  import { resolve } from "$app/paths";
  import { buttonVariants } from "../ui/button/index.ts";

  let { code }: { code: string } = $props();

  // A room code rather than a path, so sign-up can only ever send the player back to a room.
  const signUp = $derived(`${resolve("/sign-up")}?room=${encodeURIComponent(code)}`);
</script>

<div class="flex w-full flex-wrap items-center justify-between gap-3">
  <p class="text-sm">
    <span class="font-medium">Save this draft</span><br />
    <span class="text-muted-foreground">It only lives in this browser.</span>
  </p>
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() is in signUp, with a query added -->
  <a href={signUp} class={buttonVariants({ size: "sm" })}>Create an account</a>
</div>
