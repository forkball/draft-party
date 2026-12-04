<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { formatDetails } from "#lib/diagnostics/details.ts";
  import { Button } from "#lib/components/ui/button/index.ts";

  const details = $derived(page.error?.details ? formatDetails(page.error.details) : null);
  let copied = $state(false);

  async function copy() {
    if (!details) return;
    try {
      await navigator.clipboard.writeText(details);
      copied = true;
    } catch {
      // No clipboard (an old browser, or not allowed): the text can still be selected.
    }
  }
</script>

<svelte:head>
  <title>{page.status} · Draft Party</title>
</svelte:head>

<h1 class="text-2xl font-bold tracking-tight">
  {page.status === 404 ? "Page not found" : "Something went wrong"}
</h1>
<p>{page.error?.message}</p>
<p><a href={resolve("/")}>Back to the start</a></p>

{#if details && page.status !== 404}
  <!-- Closed, so it doesn't get in the way. Nothing private: it's meant to be pasted to us. -->
  <details class="mt-6 text-sm">
    <summary class="cursor-pointer text-muted-foreground">For nerds</summary>
    <pre
      class="mt-2 overflow-x-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]">{details}</pre>
    <Button variant="outline" size="sm" class="mt-2" onclick={copy}>
      {copied ? "Copied" : "Copy"}
    </Button>
  </details>
{/if}
