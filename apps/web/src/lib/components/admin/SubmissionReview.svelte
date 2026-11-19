<script lang="ts">
  import type { ArtistSuggestionStatus, ArtistSuggestionView } from "@draft/api";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";

  let {
    load,
    setStatus,
  }: {
    load: (status: ArtistSuggestionStatus) => Promise<ArtistSuggestionView[]>;
    setStatus: (id: string, status: ArtistSuggestionStatus) => Promise<void>;
  } = $props();

  const TABS: { status: ArtistSuggestionStatus; label: string }[] = [
    { status: "open", label: "Open" },
    { status: "accepted", label: "Accepted" },
    { status: "declined", label: "Declined" },
  ];

  let tab = $state<ArtistSuggestionStatus>("open");
  let items = $state<ArtistSuggestionView[]>();
  let error = $state("");
  // Which submission an action is running on, so only its buttons wait.
  let busy = $state<string>();

  $effect(() => {
    const status = tab;
    items = undefined;
    error = "";
    load(status).then(
      (loaded) => {
        if (tab === status) items = loaded;
      },
      (e) => {
        if (tab === status) error = errorMessage(e);
      },
    );
  });

  async function move(item: ArtistSuggestionView, status: ArtistSuggestionStatus) {
    busy = item.id;
    error = "";
    try {
      await setStatus(item.id, status);
      // It now belongs to another tab.
      items = items?.filter((other) => other.id !== item.id);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = undefined;
    }
  }

  function summary(item: ArtistSuggestionView): string {
    const name = item.artistName ?? "an artist";
    switch (item.kind) {
      case "tier":
        return `Move ${name} from ${tierLabel(item.currentTier ?? 0)} to ${tierLabel(item.suggestedTier ?? 0)}`;
      case "add":
        return item.suggestedTier
          ? `Add ${name} (${tierLabel(item.suggestedTier)})`
          : `Add ${name}`;
      case "other":
        return item.artistName ? `About ${item.artistName}` : "General";
    }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="flex gap-2" role="group" aria-label="Status">
  {#each TABS as t (t.status)}
    <Button
      variant={tab === t.status ? "default" : "outline"}
      size="sm"
      aria-pressed={tab === t.status}
      onclick={() => (tab = t.status)}
    >
      {t.label}
    </Button>
  {/each}
</div>

{#if error}<ErrorAlert message={error} />{/if}

{#if items === undefined}
  {#if !error}<p class="text-muted-foreground">Loading…</p>{/if}
{:else if items.length === 0}
  <p class="text-muted-foreground">
    {tab === "open" ? "Nothing to review. You're all caught up." : `No ${tab} submissions.`}
  </p>
{:else}
  <ul
    class="flex flex-col gap-3"
    aria-label="{TABS.find((t) => t.status === tab)?.label} submissions"
  >
    {#each items as item (item.id)}
      <li>
        <Card.Root>
          <Card.Content class="flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <Badge variant="secondary">Festival</Badge>
              <span class="text-xs text-muted-foreground">{when(item.createdAt)}</span>
            </div>
            <p class="font-medium [overflow-wrap:anywhere]">{summary(item)}</p>
            {#if item.note}
              <p class="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{item.note}</p>
            {/if}
            <p class="text-xs text-muted-foreground">
              From {item.submittedBy ?? "a guest"}
            </p>
            <div class="flex flex-wrap gap-2 pt-1">
              {#if tab === "open"}
                <Button
                  size="sm"
                  disabled={busy === item.id}
                  onclick={() => move(item, "accepted")}
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === item.id}
                  onclick={() => move(item, "declined")}
                >
                  Decline
                </Button>
              {:else}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy === item.id}
                  onclick={() => move(item, "open")}
                >
                  Reopen
                </Button>
              {/if}
            </div>
          </Card.Content>
        </Card.Root>
      </li>
    {/each}
  </ul>
{/if}
