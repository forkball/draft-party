<script lang="ts">
  import { page } from "$app/state";
</script>

<svelte:head>
  <title>Room {page.params.code} · Draft Party</title>
</svelte:head>

<h1>Room {page.params.code}</h1>
<p>The lobby and the live draft will be here.</p>
