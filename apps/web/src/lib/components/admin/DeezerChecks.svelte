<script lang="ts">
  import { deezerArtistUrl, type AdminArtist, type AdminDeezerCheck } from "@draft/api";
  import { resolve } from "$app/paths";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ui/ErrorAlert.svelte";
  import ExternalLink from "../ui/ExternalLink.svelte";
  import { Button } from "../ui/button/index.ts";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import * as Card from "../ui/card/index.ts";

  /** Artists whose Deezer page an admin should check, after a backfill wasn't sure of it. */
  let {
    artists,
    confirm,
    onconfirmed,
  }: {
    artists: AdminArtist[];
    /** Keeps the artist's Deezer ID as an admin's, which takes them off the list. */
    confirm: (artist: AdminArtist) => Promise<AdminArtist>;
    onconfirmed: () => void;
  } = $props();

  const REASONS: Record<AdminDeezerCheck, string> = {
    "shared-name": "Other artists on Deezer have this name, so this one is a guess.",
    "no-sample": "Their Deezer page has no sample to play.",
    "not-found": "No Deezer page found, so players get no sample of them.",
  };

  // Only the catalog's: artists out of it are never drafted.
  const toCheck = $derived(artists.filter((a) => a.deezerCheck !== null && a.tier !== null));

  let busy = $state<string>();
  let error = $state("");

  async function onconfirm(artist: AdminArtist) {
    busy = artist.id;
    error = "";
    try {
      await confirm(artist);
      onconfirmed();
    } catch (e) {
      error = errorMessage(e);
    } finally {
      busy = undefined;
    }
  }
</script>

<!-- Folded by default: it's a to-do list for now and then, and the filters below are what admins use most. -->
<Card.Root class="py-0">
  <details class="group">
    <summary
      class="flex cursor-pointer list-none items-center justify-between gap-3 px-6 py-4 [&::-webkit-details-marker]:hidden"
    >
      <h2 class="font-medium">
        Deezer pages to check
        <span class="ml-1 text-sm font-normal text-muted-foreground">{toCheck.length}</span>
      </h2>
      <ChevronDownIcon
        class="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>
    <Card.Content class="flex flex-col gap-3 pb-6">
      <p class="text-sm text-muted-foreground">
        Samples come from each artist's Deezer page, and the backfill wasn't sure of these. Open
        their page: if it's them, confirm it. If not, open the artist and paste the right one.
      </p>
      {#if error}<ErrorAlert message={error} />{/if}
      {#if toCheck.length === 0}
        <p class="text-sm text-muted-foreground">Nothing to check.</p>
      {:else}
        <ul class="flex flex-col divide-y" aria-label="Deezer pages to check">
          {#each toCheck as artist (artist.id)}
            <li
              class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="flex min-w-0 flex-col gap-0.5">
                <a
                  href={resolve("/admin/artists/[id]", { id: artist.id })}
                  class="font-medium [overflow-wrap:anywhere]">{artist.name}</a
                >
                <span class="text-sm text-muted-foreground">{REASONS[artist.deezerCheck!]}</span>
              </div>
              {#if artist.deezerId !== null}
                <div class="flex shrink-0 items-center gap-3 text-sm">
                  <ExternalLink href={deezerArtistUrl(artist.deezerId)}>Their page</ExternalLink>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy !== undefined}
                    onclick={() => onconfirm(artist)}
                    aria-label="It's {artist.name}">It's them</Button
                  >
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </Card.Content>
  </details>
</Card.Root>
