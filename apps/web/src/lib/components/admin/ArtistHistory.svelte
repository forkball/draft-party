<script lang="ts">
  import type {
    ArtistEditView,
    ArtistFieldChange,
    ArtistFieldValue,
    Decade,
    Genre,
  } from "@draft/api";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { GENRE_LABELS, decadeLabel } from "#lib/rooms/settings.ts";

  let { edits }: { edits: ArtistEditView[] } = $props();

  const LABELS: Record<ArtistFieldChange["field"], string> = {
    name: "Name",
    genres: "Genres",
    decades: "Decades",
    tier: "Tier",
    deezerId: "Deezer ID",
    added: "Added by an admin",
    removed: "Removed by an admin",
  };

  // Null was what an artist had before anyone set it: whatever the import said.
  function value(field: ArtistFieldChange["field"], v: ArtistFieldValue): string {
    switch (field) {
      case "name":
        return v === null ? "automatic" : String(v);
      case "genres":
        return v === null
          ? "automatic"
          : (v as string[]).map((g) => GENRE_LABELS[g as Genre] ?? g).join(", ") || "none";
      case "decades":
        return v === null
          ? "from their top tracks"
          : (v as Decade[]).map(decadeLabel).join(", ") || "none";
      case "tier":
        return v === null ? "set by popularity" : `${v as number}. ${tierLabel(v as number)}`;
      case "deezerId":
        return v === null ? "automatic" : String(v);
      case "added":
      case "removed":
        return v ? "yes" : "no";
    }
  }

  function how(edit: ArtistEditView): string {
    const who = edit.by ? `by ${edit.by}` : "carried over from before edits recorded who";
    const why = edit.suggestionId
      ? edit.isUndo
        ? "undoing an accepted suggestion"
        : "accepting a suggestion"
      : edit.isUndo
        ? "undoing an earlier change"
        : "edited directly";
    return [who, why, edit.undone && "undone since"].filter(Boolean).join(" · ");
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
</script>

{#if edits.length === 0}
  <p class="text-muted-foreground">No changes yet.</p>
{:else}
  <ol class="flex flex-col divide-y" aria-label="Changes">
    {#each edits as edit (edit.id)}
      <li class="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
        <span class="text-xs text-muted-foreground">{when(edit.createdAt)}</span>
        <ul class="text-sm">
          {#each edit.changes as change (change.field)}
            <li class="[overflow-wrap:anywhere]">
              {LABELS[change.field]}: {value(change.field, change.before)} → {value(
                change.field,
                change.after,
              )}
            </li>
          {/each}
        </ul>
        <span class="text-xs text-muted-foreground">{how(edit)}</span>
      </li>
    {/each}
  </ol>
{/if}
