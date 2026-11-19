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
    </Card.Content>
  </Card.Root>
{/if}
