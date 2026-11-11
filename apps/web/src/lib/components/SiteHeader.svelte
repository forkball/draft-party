<script lang="ts">
  import { resolve } from "$app/paths";

  let { title = "Draft Party" }: { title?: string } = $props();
</script>

<header>
  <a href={resolve("/")}>{title}</a>
</header>

<style>
  header {
    padding: 1rem 1.5rem;
    border-bottom: 1px solid #e5e5e5;
  }

  a {
    font-weight: 700;
    color: inherit;
    text-decoration: none;
  }
</style>
