<script lang="ts">
  import type { Snippet } from "svelte";
  import { Label } from "./label/index.ts";
  import { cn } from "./shadcn.ts";

  /** A form control with its label above it. Give the control the same `id`. */
  let {
    id,
    label,
    class: className,
    labelClass,
    children,
  }: {
    id: string;
    label: string | Snippet;
    class?: string;
    labelClass?: string;
    children: Snippet;
  } = $props();
</script>

<div class={cn("flex flex-col gap-1.5", className)}>
  <Label for={id} class={labelClass}>
    {#if typeof label === "string"}{label}{:else}{@render label()}{/if}
  </Label>
  {@render children()}
</div>
