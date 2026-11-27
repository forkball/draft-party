<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/session/account.svelte.ts";
  import { admin } from "#lib/api/endpoints.ts";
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
    Accepting a tier change, an addition or a removal changes the catalog right away. Drafts already
    running keep the artists they started with. Reopening or declining it undoes the change, unless
    the artist has been changed again since. To change an artist directly, or see their history, go
    to <a href={resolve("/admin/artists")}>Artists</a>.
  </p>
  <SubmissionReview
    load={(status) => admin().suggestions(status)}
    setStatus={(id, status, tier) => admin().setStatus(id, status, tier)}
  />
{:else}
  <p>Only admins can review submissions.</p>
  <p><a href={resolve("/submissions")}>Send a submission</a> instead.</p>
{/if}
