<script lang="ts">
  import { resolve } from "$app/paths";
  import * as Card from "../ui/card/index.ts";

  let { isAdmin }: { isAdmin: boolean } = $props();
</script>

<!-- Admins reach review from Feedback, so the nav stays the same for everyone. -->
{#if isAdmin}
  <Card.Root class="border-primary/30">
    <Card.Content>
      <a
        href={resolve("/admin/submissions")}
        class="flex flex-col gap-0.5 hover:no-underline [&:hover_.title]:underline"
      >
        <span class="title font-medium">Review submissions</span>
        <span class="text-sm text-muted-foreground">
          Accept or decline what players have sent. Only admins see this.
        </span>
      </a>
      <a
        href={resolve("/admin/artists")}
        class="mt-3 flex flex-col gap-0.5 border-t pt-3 hover:no-underline [&:hover_.title]:underline"
      >
        <span class="title font-medium">Edit artists</span>
        <span class="text-sm text-muted-foreground">
          Change any artist directly, and see each one's history.
        </span>
      </a>
    </Card.Content>
  </Card.Root>
{/if}
