<script lang="ts">
  import { resolve } from "$app/paths";

  let { title = "Draft Party" }: { title?: string } = $props();
</script>

<header class="mx-auto max-w-lg px-4 pt-4">
  <a href={resolve("/")} class="font-bold hover:no-underline">{title}</a>
</header>
