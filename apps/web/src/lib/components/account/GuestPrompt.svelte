<script lang="ts">
  import { resolve } from "$app/paths";
  import { buttonVariants } from "../ui/button/index.ts";
</script>

<p>
  You're playing as a guest, so your rooms only live in this browser. With an account, you keep a
  history of your drafts and wins on any device.
</p>
<div class="flex flex-wrap gap-3">
  <a href={resolve("/sign-up")} class={buttonVariants()}>Create an account</a>
  <a href={resolve("/sign-in")} class={buttonVariants({ variant: "outline" })}>Sign in</a>
</div>
