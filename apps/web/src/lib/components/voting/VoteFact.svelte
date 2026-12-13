<script lang="ts">
  import type { Snippet } from "svelte";
  import GroupTitle from "../ui/GroupTitle.svelte";

  /** One fact at the top of the vote card, like the time left, under its title. */
  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<!-- Reaches out by its padding, so its text lines up with the card's and the table's. -->
<div class="-mx-4 rounded-lg border bg-muted/40 px-4 py-3">
  <GroupTitle as="p">{title}</GroupTitle>
  {@render children()}
</div>
