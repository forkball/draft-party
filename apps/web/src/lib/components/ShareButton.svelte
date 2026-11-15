<script lang="ts">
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

<button type="button" class="secondary" onclick={share}>Share link</button>
<span class="muted" role="status">{status}</span>
