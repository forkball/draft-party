<script lang="ts">
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

<svelte:head>
  <title>Draft fixtures · Draft Party</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<data.Fixtures />
