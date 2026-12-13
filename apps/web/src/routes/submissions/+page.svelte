<script lang="ts">
  import { resolve } from "$app/paths";
  import { accountState } from "#lib/session/account.svelte.ts";
  import ReviewEntry from "#lib/components/admin/ReviewEntry.svelte";
  import * as Card from "#lib/components/ui/card/index.ts";
  import PageHeading from "#lib/components/ui/PageHeading.svelte";

  const itemClass = "flex flex-col gap-0.5 hover:no-underline [&:hover_.title]:underline";
</script>

<svelte:head>
  <title>Submissions · Draft Party</title>
</svelte:head>

<header class="flex flex-col gap-2">
  <PageHeading>Submissions</PageHeading>
  <p class="text-muted-foreground">
    Help keep each theme's catalog right. Pick what you'd like to send: an admin reads every
    submission, and the ones they accept change the catalog.
  </p>
</header>

<ReviewEntry isAdmin={accountState.account?.isAdmin ?? false} />

<!-- One section per theme. A new theme adds its own. -->
<Card.Root>
  <Card.Header>
    <Card.Title><h2>Festival</h2></Card.Title>
    <Card.Description>The artists festival drafts put up for auction</Card.Description>
  </Card.Header>
  <Card.Content>
    <ul class="flex flex-col divide-y" aria-label="Festival submissions">
      <li class="py-3 first:pt-0 last:pb-0">
        <a href={resolve("/festival/artists")} class={itemClass}>
          <span class="title font-medium">An artist is in the wrong tier</span>
          <span class="text-sm text-muted-foreground">
            Find them in the catalog and say where they belong.
          </span>
        </a>
      </li>
      <li class="py-3 first:pt-0 last:pb-0">
        <a href={resolve("/festival/artists/suggest/[[artist]]", {})} class={itemClass}>
          <span class="title font-medium">An artist is missing</span>
          <span class="text-sm text-muted-foreground">Suggest someone to add.</span>
        </a>
      </li>
      <li class="py-3 first:pt-0 last:pb-0">
        <a href={resolve("/festival/artists/suggest/remove")} class={itemClass}>
          <span class="title font-medium">An artist shouldn't be here</span>
          <span class="text-sm text-muted-foreground">Suggest someone to remove.</span>
        </a>
      </li>
      <li class="py-3 first:pt-0 last:pb-0">
        <a href={resolve("/festival/artists/suggest/genres")} class={itemClass}>
          <span class="title font-medium">An artist has the wrong genres</span>
          <span class="text-sm text-muted-foreground">
            Say which genres they belong in, so genre rooms get them right.
          </span>
        </a>
      </li>
      <li class="py-3 first:pt-0 last:pb-0">
        <a href={resolve("/festival/artists/suggest/other")} class={itemClass}>
          <span class="title font-medium">Something else</span>
          <span class="text-sm text-muted-foreground">A wrong name, a duplicate.</span>
        </a>
      </li>
    </ul>
  </Card.Content>
</Card.Root>
