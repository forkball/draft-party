<script lang="ts">
  import type { CatalogArtist } from "@draft/api";
  import { TIER_COUNT } from "@draft/game";
  import { Combobox } from "bits-ui";
  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { nameMatches } from "#lib/artists/search.ts";
  import { tierLabel } from "#lib/draft/tiers.ts";

  let {
    artists,
    value = $bindable(""),
    id,
    disabled = false,
    optional = false,
  }: {
    /** The catalog, headliners first. */
    artists: CatalogArtist[];
    /** The picked artist's id, or "" for none. */
    value?: string;
    /** For the label. */
    id: string;
    disabled?: boolean;
    /** Offers "No particular artist". */
    optional?: boolean;
  } = $props();

  // The catalog has well over a thousand artists, too many to scroll through,
  // so typing narrows the list down. Opening it shows everyone again.
  let search = $state("");
  let open = $state(false);
  const picked = $derived(artists.find((a) => a.id === value));
  const groups = $derived(
    Array.from({ length: TIER_COUNT }, (_, i) => ({
      tier: i + 1,
      artists: artists.filter((a) => a.tier === i + 1 && nameMatches(a.name, search)),
    })).filter((group) => group.artists.length > 0),
  );

  const NONE_LABEL = "No particular artist";
  const itemClass =
    "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50";
</script>

{#snippet item(itemValue: string, label: string)}
  <Combobox.Item value={itemValue} {label} class={itemClass}>
    {#snippet children({ selected })}
      <span class="[overflow-wrap:anywhere]">{label}</span>
      {#if selected}
        <CheckIcon class="pointer-events-none absolute right-2 size-4" />
      {/if}
    {/snippet}
  </Combobox.Item>
{/snippet}

<Combobox.Root
  type="single"
  {disabled}
  bind:value
  bind:open
  inputValue={picked?.name ?? ""}
  onOpenChange={(isOpen) => {
    if (!isOpen) search = "";
  }}
>
  <div class="relative">
    <Combobox.Input
      {id}
      class="h-10 w-full min-w-0 rounded-md border border-input bg-transparent py-1 pr-9 pl-2.5 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30"
      placeholder="Search for an artist"
      autocomplete="off"
      oninput={(e) => {
        search = e.currentTarget.value;
        // Bits UI only opens on keys, so pasting or autocorrect would search unseen.
        open = true;
      }}
      onclick={() => (open = true)}
    />
    <Combobox.Trigger
      class="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground disabled:opacity-50"
      aria-label="Show all artists"
    >
      <ChevronDownIcon class="pointer-events-none size-4" />
    </Combobox.Trigger>
  </div>
  <Combobox.Portal>
    <Combobox.Content
      sideOffset={4}
      class="relative z-50 max-h-80 w-(--bits-combobox-anchor-width) min-w-36 overflow-x-hidden overflow-y-auto rounded-md bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {#if optional && !search.trim()}
        {@render item("", NONE_LABEL)}
      {/if}
      {#each groups as group (group.tier)}
        <Combobox.Group>
          <Combobox.GroupHeading class="px-2 py-1.5 text-xs text-muted-foreground">
            {tierLabel(group.tier)}
          </Combobox.GroupHeading>
          {#each group.artists as a (a.id)}
            {@render item(a.id, a.name)}
          {/each}
        </Combobox.Group>
      {:else}
        <p class="px-2 py-1.5 text-sm text-muted-foreground">
          No artist matches “{search.trim()}”.
        </p>
      {/each}
    </Combobox.Content>
  </Combobox.Portal>
</Combobox.Root>
