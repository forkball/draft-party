<script lang="ts">
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  let title = $derived(`Vote on room ${data.code} · Draft Party`);
</script>

<svelte:head>
  <title>{title}</title>
  <meta property="og:title" content={title} />
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">Vote on room {data.code}</h1>
<p>API status, fetched on the server: <strong>{data.apiStatus}</strong></p>
