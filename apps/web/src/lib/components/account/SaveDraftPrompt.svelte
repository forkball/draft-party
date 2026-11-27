<script lang="ts">
  import { authPage } from "#lib/session/return-room.ts";
  import { buttonVariants } from "../ui/button/index.ts";

  let { code }: { code: string } = $props();
</script>

<div class="flex w-full flex-wrap items-center justify-between gap-3">
  <p class="text-sm">
    <span class="font-medium">Save this draft</span><br />
    <span class="text-muted-foreground">It only lives in this browser.</span>
  </p>
  <div class="flex gap-2">
    <!-- eslint-disable svelte/no-navigation-without-resolve -- authPage uses resolve(), with ?room= added -->
    <a href={authPage("/sign-in", code)} class={buttonVariants({ variant: "ghost", size: "sm" })}>
      Sign in
    </a>
    <a href={authPage("/sign-up", code)} class={buttonVariants({ size: "sm" })}>Create an account</a
    >
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </div>
</div>
