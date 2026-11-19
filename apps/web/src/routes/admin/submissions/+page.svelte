<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/account.svelte.ts";
  import { admin } from "#lib/api.ts";
  import SubmissionReview from "#lib/components/admin/SubmissionReview.svelte";
</script>

<svelte:head>
  <title>Review submissions · Draft Party</title>
</svelte:head>

<p class="text-sm"><a href={resolve("/submissions")}>← Feedback</a></p>
<h1 class="text-2xl font-bold tracking-tight">Review submissions</h1>

{#if !accountState.loaded}
  <p class="text-muted-foreground">Loading…</p>
{:else if accountState.account?.isAdmin}
  <p class="text-muted-foreground">
    Accepting a submission only marks it handled: make the change in the catalog by hand.
  </p>
  <SubmissionReview
    load={(status) => admin().suggestions(status)}
    setStatus={(id, status) => admin().setStatus(id, status)}
  />
{:else}
  <p>Only admins can review submissions.</p>
  <p><a href={resolve("/submissions")}>Send a submission</a> instead.</p>
{/if}
