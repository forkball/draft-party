<script lang="ts">
  import { resolve } from "$app/paths";

  let { title = "Draft Party" }: { title?: string } = $props();
</script>

<header class="mx-auto flex max-w-lg items-baseline justify-between gap-4 px-4 pt-4">
  <a href={resolve("/")} class="font-bold hover:no-underline">{title}</a>
  <nav aria-label="Site">
    <a href={resolve("/artists")} class="text-sm">Artists</a>
  </nav>
</header>
