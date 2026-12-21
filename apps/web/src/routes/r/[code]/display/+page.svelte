<script lang="ts">
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import DisplayScreen from "#lib/components/display/DisplayScreen.svelte";
  import PageMeta from "#lib/components/site/PageMeta.svelte";
  import { DisplayPage } from "#lib/display/display.svelte.ts";
  import { rooms } from "#lib/api/endpoints.ts";
  import { openDisplayRoom } from "#lib/live/connect.ts";
  import { samplePlayer } from "#lib/samples/player.svelte.ts";
  import { voteApi } from "#lib/voting/api.ts";

  const code = $derived(page.params.code!.toUpperCase());
  const url = (path: string) => new URL(path, page.url.origin).href;
  const api = rooms();

  // A fresh state for each room, so nothing carries over when the code changes.
  const display = $derived(
    new DisplayPage(code, {
      openDisplay: openDisplayRoom,
      getRoom: (code) => api.get(code),
      player: samplePlayer,
    }),
  );
  $effect(() => display.start());

  // Sized for a screen across the room: everything is in rems, so a bigger root scales it all.
  // By the long side, capped by the short one, so a portrait screen scales like a landscape one
  // (its board stacks instead), and the board still fits a short window as well as a wide one.
  $effect(() => {
    const root = document.documentElement;
    root.style.fontSize = "clamp(12px, min(1.1vmax, 2vmin), 36px)";
    return () => root.style.removeProperty("font-size");
  });
</script>

<PageMeta
  title="Room {code} display · Draft Party"
  cardTitle="You're invited to a Draft Party"
  noindex
/>

{#key code}
  <DisplayScreen
    page={display}
    joinUrl={url(resolve("/r/[code]", { code }))}
    voteUrl={url(resolve("/vote/[code]", { code }))}
    voteApi={() => voteApi(code)}
    host={{
      updateSettings: (patch) => api.updateSettings(code, patch),
      deleteRoom: () => api.delete(code),
      ondeleted: () => void goto(resolve("/")),
    }}
  />
{/key}
