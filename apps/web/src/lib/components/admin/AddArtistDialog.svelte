<script lang="ts">
  import { lastfmArtistName, type AddArtistRequest, type AdminArtist } from "@draft/api";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import { TIER_COUNT } from "@draft/game";
  import { tierLabel } from "#lib/draft/tiers.ts";
  import { errorMessage } from "#lib/errors.ts";
  import ErrorAlert from "../ErrorAlert.svelte";
  import { Button, buttonVariants } from "../ui/button/index.ts";
  import * as Dialog from "../ui/dialog/index.ts";
  import { Input } from "../ui/input/index.ts";
  import { Label } from "../ui/label/index.ts";

  let {
    add,
    onadded,
  }: {
    add: (body: AddArtistRequest) => Promise<AdminArtist>;
    onadded: (artist: AdminArtist) => void;
  } = $props();

  const uid = $props.id();
  const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);

  let open = $state(false);
  let name = $state("");
  let tier = $state("");
  let adding = $state(false);
  let error = $state("");

  // A pasted Last.fm link adds the artist it's for, spelled exactly as Last.fm spells them.
  const fromLink = $derived(lastfmArtistName(name));
  const nameToAdd = $derived(fromLink ?? name.trim());

  // Each opening starts blank, so a half-typed name from last time doesn't add the wrong artist.
  function onOpenChange(next: boolean) {
    if (next) {
      name = "";
      tier = "";
      error = "";
    }
  }

  async function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!nameToAdd) return;
    adding = true;
    error = "";
    try {
      const added = await add({ name: nameToAdd, ...(tier && { tier: Number(tier) }) });
      open = false;
      onadded(added);
    } catch (e) {
      error = errorMessage(e);
    } finally {
      adding = false;
    }
  }
</script>

<Dialog.Root bind:open {onOpenChange}>
  <Dialog.Trigger class={buttonVariants({ class: "h-10 shrink-0" })}>
    <PlusIcon />
    Add an artist
  </Dialog.Trigger>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>Add an artist</Dialog.Title>
      <Dialog.Description>
        By popularity looks them up on Last.fm, with their genres and Deezer page. Pick a tier for
        someone Last.fm doesn't know.
      </Dialog.Description>
    </Dialog.Header>
    <form id="{uid}-form" class="flex flex-col gap-4" {onsubmit}>
      <div class="flex flex-col gap-1.5">
        <Label for="{uid}-name">Name or Last.fm link</Label>
        <Input
          id="{uid}-name"
          class="h-10"
          bind:value={name}
          disabled={adding}
          autocomplete="off"
          aria-describedby="{uid}-name-help"
        />
        <p id="{uid}-name-help" class="text-xs text-muted-foreground">
          {#if fromLink}
            Adds <span class="font-medium text-foreground">{fromLink}</span>, as Last.fm spells
            them.
          {:else}
            A link to their Last.fm page gets their name exactly right.
          {/if}
        </p>
      </div>
      <div class="flex flex-col gap-1.5">
        <Label for="{uid}-tier">Tier</Label>
        <select
          id="{uid}-tier"
          class="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          bind:value={tier}
          disabled={adding}
        >
          <option value="">By popularity</option>
          {#each tiers as t (t)}
            <option value={String(t)}>{t}. {tierLabel(t)}</option>
          {/each}
        </select>
      </div>
      {#if error}<ErrorAlert message={error} />{/if}
    </form>
    <Dialog.Footer>
      <Dialog.Close class={buttonVariants({ variant: "outline" })} disabled={adding}>
        Cancel
      </Dialog.Close>
      <Button type="submit" form="{uid}-form" disabled={adding || !nameToAdd}>
        {adding ? "Adding…" : "Add"}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
