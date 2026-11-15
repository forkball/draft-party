<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
</script>

<svelte:head>
  <title>{page.status} · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">
  {page.status === 404 ? "Page not found" : "Something went wrong"}
</h1>
<p>{page.error?.message}</p>
<p><a href={resolve("/")}>Back to the start</a></p>
