<script lang="ts">
  import type { ArtistSuggestionStatus, ArtistSuggestionView, SuggestionEffect } from "@draft/api";
  import { TIER_COUNT } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import { genresLabel } from "#lib/rooms/settings.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Badge } from "../ui/badge/index.ts";
  import { Button } from "../ui/button/index.ts";
  import * as Card from "../ui/card/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    load,
    setStatus,
  }: {
    load: (status: ArtistSuggestionStatus) => Promise<ArtistSuggestionView[]>;
    /** `tier` places the artist when accepting a tier change or an addition. */
    setStatus: (id: string, status: ArtistSuggestionStatus, tier?: number) => Promise<void>;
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
  // The tier each open tier change or addition goes in on Accept, by submission id. Unset
  // means the suggested one.
  let tierChoice = $state<Record<string, string>>({});
  const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);
  // An addition can leave its tier to the artist's popularity, which the API looks up.
  const BY_LISTENERS = "listeners";

  const placesArtist = (item: ArtistSuggestionView) => item.kind === "tier" || item.kind === "add";
  const chosenTier = (item: ArtistSuggestionView): number | undefined => {
    const chosen = tierChoice[item.id];
    if (chosen === BY_LISTENERS) return undefined;
    return chosen ? Number(chosen) : (item.suggestedTier ?? undefined);
  };
  // A tier change needs a tier; an addition without one goes in by popularity.
  const needsTier = (item: ArtistSuggestionView) => item.kind === "tier" && !chosenTier(item);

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
      const tier = status === "accepted" && placesArtist(item) ? chosenTier(item) : undefined;
      await setStatus(item.id, status, tier);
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
      case "remove":
        return item.currentTier
          ? `Remove ${name} (${tierLabel(item.currentTier)})`
          : `Remove ${name}`;
      case "genres": {
        const from = item.currentGenres?.length ? genresLabel(item.currentGenres) : "no genres";
        return `Change ${name}'s genres from ${from} to ${genresLabel(item.suggestedGenres ?? [])}`;
      }
      case "other":
        return item.artistName ? `About ${item.artistName}` : "General";
    }
  }

  // What Accept does, so the admin knows before they press it.
  function acceptEffect(item: ArtistSuggestionView): string {
    switch (item.kind) {
      case "tier":
        return "Accepting moves them in the catalog.";
      case "add":
        return "Accepting adds them to the catalog.";
      case "remove":
        return "Accepting takes them out of the catalog.";
      case "genres":
        return "Accepting sets their genres in the catalog.";
      case "other":
        return "Accepting only marks it handled: make the change by hand.";
    }
  }

  // Whether an accepted change still stands, and where the artist is now.
  function effectText({ inEffect, tier }: SuggestionEffect): string {
    const now = tier ? `${tierLabel(tier)} now` : "not in the catalog";
    return `${inEffect ? "In effect" : "No longer in effect"}: ${now}`;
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
            {#if tab === "accepted" && item.effect}
              <p class="text-xs text-muted-foreground">{effectText(item.effect)}</p>
            {/if}
            {#if tab === "open"}
              <p class="text-xs text-muted-foreground">{acceptEffect(item)}</p>
              {#if placesArtist(item)}
                {@const tier = chosenTier(item)}
                <div class="flex min-w-0 flex-col gap-1.5">
                  <Label for="tier-{item.id}">Tier</Label>
                  <select
                    id="tier-{item.id}"
                    class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-64"
                    disabled={busy === item.id}
                    bind:value={
                      () => (tier ? String(tier) : item.kind === "add" ? BY_LISTENERS : ""),
                      (v) => (tierChoice[item.id] = v)
                    }
                  >
                    {#if item.kind === "add"}
                      <option value={BY_LISTENERS}>By popularity</option>
                    {:else if !tier}
                      <option value="" disabled>Pick a tier</option>
                    {/if}
                    {#each tiers as t (t)}
                      <option value={String(t)}>{t}. {tierLabel(t)}</option>
                    {/each}
                  </select>
                </div>
              {/if}
            {/if}
            <div class="flex flex-wrap gap-2 pt-1">
              {#if tab === "open"}
                <Button
                  size="sm"
                  disabled={busy === item.id || needsTier(item)}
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
