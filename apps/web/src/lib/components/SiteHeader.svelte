<script lang="ts">
  import { resolve } from "$app/paths";

  let { title = "Draft Party" }: { title?: string } = $props();
</script>

<header>
  <a href={resolve("/")}>{title}</a>
</header>
