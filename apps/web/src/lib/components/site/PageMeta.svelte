<script lang="ts">
  import { PREVIEW_IMAGE, SITE_DESCRIPTION } from "#lib/site/meta.ts";

  let {
    title,
    cardTitle = title,
    description = SITE_DESCRIPTION,
    noindex = false,
  }: {
    /** The browser tab's title. */
    title: string;
    /** The title in link previews, when it differs from the tab's. */
    cardTitle?: string;
    description?: string;
    noindex?: boolean;
  } = $props();
</script>

<!-- What chat apps and search engines show for a shared link. -->
<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Draft Party" />
  <meta property="og:title" content={cardTitle} />
  <meta property="og:description" content={description} />
  <meta property="og:image" content={PREVIEW_IMAGE.url} />
  <meta property="og:image:width" content={String(PREVIEW_IMAGE.width)} />
  <meta property="og:image:height" content={String(PREVIEW_IMAGE.height)} />
  <meta property="og:image:alt" content={PREVIEW_IMAGE.alt} />
  <meta name="twitter:card" content="summary_large_image" />
  {#if noindex}
    <meta name="robots" content="noindex" />
  {/if}
</svelte:head>
