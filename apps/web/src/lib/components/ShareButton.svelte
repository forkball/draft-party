<script lang="ts">
  import Share2Icon from "@lucide/svelte/icons/share-2";
  import { Button } from "./ui/button/index.ts";

  let { code, url }: { code: string; url: string } = $props();

  let status = $state("");

  async function share() {
    const data = { title: "Draft Party", text: `Join my Draft Party room: ${code}`, url };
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
    } catch {
      status = "Copy this link: " + url;
    }
  }
</script>

<Button variant="secondary" onclick={share}>
  <Share2Icon aria-hidden="true" />
  Share link
</Button>
<span class="text-sm [overflow-wrap:anywhere] text-muted-foreground" role="status">
  {status}
</span>
