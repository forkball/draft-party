<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { formatDetails } from "#lib/diagnostics/details.ts";
  import { Button } from "#lib/components/ui/button/index.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  const details = $derived(page.error?.details ? formatDetails(page.error.details) : null);
  let copied = $state(false);
  let reset: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(reset));

  async function copy() {
    if (!details) return;
    try {
      await navigator.clipboard.writeText(details);
      copied = true;
      clearTimeout(reset);
      reset = setTimeout(() => (copied = false), 2000);
    } catch {
      // No clipboard (an old browser, or not allowed): the text can still be selected.
    }
  }
</script>

<svelte:head>
  <title>{page.status} · Draft Party</title>
</svelte:head>

<PageHeading>
  {page.status === 404 ? "Page not found" : "Something went wrong"}
</PageHeading>
<p>{page.error?.message}</p>
<p><a href={resolve("/")}>Back to the start</a></p>

{#if details && page.status !== 404}
  <!-- Closed, so it doesn't get in the way. Nothing private: it's meant to be pasted to us. -->
  <details class="mt-6 text-sm">
    <summary class="cursor-pointer text-muted-foreground">For nerds</summary>
    <div class="relative mt-2">
      <!-- Right padding, so the text never runs under the button. -->
      <pre
        class="overflow-x-auto rounded-md bg-muted p-3 pr-12 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{details}</pre>
      <!-- Inline icons rather than Lucide's: error pages render on the server, where those break. -->
      <Button
        variant="ghost"
        size="icon-sm"
        class="absolute top-1.5 right-1.5 bg-muted"
        aria-label={copied ? "Copied" : "Copy the details"}
        title={copied ? "Copied" : "Copy"}
        onclick={copy}
      >
        <svg
          viewBox="0 0 24 24"
          class="size-4"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          {#if copied}
            <path d="M20 6 9 17l-5-5" />
          {:else}
            <rect x="9" y="9" width="12" height="12" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          {/if}
        </svg>
      </Button>
    </div>
  </details>
{/if}
