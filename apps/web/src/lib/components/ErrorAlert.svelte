<script lang="ts">
  import { cn } from "#lib/utils.ts";
  import * as Alert from "./ui/alert/index.ts";

  let { message, class: className }: { message: string; class?: string } = $props();
</script>

<!-- The Alert has role="alert", so screen readers announce the message when it appears. -->
<Alert.Root variant="destructive" class={cn("border-destructive/30 bg-destructive/5", className)}>
  <Alert.Description class="text-pretty">{message}</Alert.Description>
</Alert.Root>
