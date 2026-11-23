<script lang="ts">
  import { resolve } from "$app/paths";
  import { buttonVariants } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";

  let { code }: { code: string } = $props();

  // A room code rather than a path, so sign-up can only ever send the player back to a room.
  const signUp = $derived(`${resolve("/sign-up")}?room=${encodeURIComponent(code)}`);
</script>

<Card.Root size="sm">
  <Card.Header>
    <Card.Title><h2>Save this draft</h2></Card.Title>
    <Card.Description>
      It only lives in this browser. A new account keeps it; signing in to an existing one doesn't.
    </Card.Description>
  </Card.Header>
  <Card.Content>
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve() is in signUp, with a query added -->
    <a href={signUp} class={buttonVariants({ size: "sm", class: "self-start" })}>
      Create an account
    </a>
  </Card.Content>
</Card.Root>
