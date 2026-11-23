<script lang="ts">
  import { resolve } from "$app/paths";
  import { buttonVariants } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";

  let { code }: { code: string } = $props();

  // A room code rather than a path, so sign-up can only ever send the player back to a room.
  const signUp = $derived(`${resolve("/sign-up")}?room=${encodeURIComponent(code)}`);
</script>

<Card.Root>
  <Card.Header>
    <Card.Title><h2>Save this draft</h2></Card.Title>
    <Card.Description>
      You're playing as a guest, so this draft only lives in this browser. Create an account to keep
      it in your history, along with your wins, on any device.
    </Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-col gap-3">
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() is in signUp, with a query added -->
    <a href={signUp} class={buttonVariants({ class: "self-start" })}>Create an account</a>
    <p class="text-sm text-muted-foreground">
      Signing in to an account you already have doesn't bring this draft with it.
    </p>
  </Card.Content>
</Card.Root>
