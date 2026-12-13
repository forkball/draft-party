<script lang="ts">
  import { cn } from "../ui/shadcn.ts";

  let { code, class: className }: { code: string; class?: string } = $props();
</script>

<span class={cn("shrink-0 font-mono font-semibold tracking-widest", className)}>{code}</span>
