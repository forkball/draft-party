<script lang="ts">
  import Share2Icon from "@lucide/svelte/icons/share-2";
  import { cn } from "#lib/components/ui/shadcn.ts";
  import { Button, type ButtonVariant } from "./button/index.ts";

  let {
    code,
    url,
    text = `Join my Draft Party room: ${code}`,
    label = "Share link",
    variant = "secondary",
    compact = false,
    class: className,
  }: {
    code: string;
    url: string;
    /** What the share sheet says with the link. */
    text?: string;
    label?: string;
    variant?: ButtonVariant;
    /**
     * Says "Link copied" in the button itself for a moment, instead of in a line
     * under it, so the button can sit in a row of others.
     */
    compact?: boolean;
    class?: string;
  } = $props();

  let status = $state("");
  /** Copying failed, so the status shows the whole link to copy by hand. */
  let fallback = $state(false);
  /** "Copied" shows in a compact button for a moment after copying. */
  let copied = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => () => clearTimeout(timer));

  async function share() {
    const data = { title: "Draft Party", text, url };
    // The share sheet on phones; the clipboard where there's none (most desktops).
    if (navigator.share && navigator.canShare?.(data) !== false) {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        // Closing the share sheet isn't a failure.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      status = "Link copied";
      fallback = false;
      copied = true;
      clearTimeout(timer);
      timer = setTimeout(() => (copied = false), 2000);
    } catch {
      status = "Copy this link: " + url;
      fallback = true;
    }
  }
</script>

<Button {variant} class={className} onclick={share}>
  <Share2Icon aria-hidden="true" />
  {compact && copied ? "Copied" : label}
</Button>
<span
  class={cn(
    "text-sm [overflow-wrap:anywhere] text-muted-foreground",
    // A compact button says "Copied" itself: the line is then only for screen readers.
    compact && !fallback && "sr-only",
    // In a row of buttons, the link gets a line of its own.
    compact && fallback && "col-span-full basis-full",
  )}
  role="status"
>
  {status}
</span>
