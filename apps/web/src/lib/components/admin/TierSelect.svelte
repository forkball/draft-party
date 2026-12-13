<script lang="ts">
  import { TIERS } from "@draft/game";
  import { tierLabel } from "@draft/festival";
  import type { Snippet } from "svelte";
  import type { HTMLSelectAttributes } from "svelte/elements";
  import NativeSelect from "../ui/NativeSelect.svelte";

  /**
   * Picks a tier, as its number in a string. `first` renders the options before
   * the tiers, like one for leaving the tier to popularity.
   */
  let {
    value = $bindable(),
    first,
    ...rest
  }: Omit<HTMLSelectAttributes, "children"> & { first?: Snippet } = $props();
</script>

<NativeSelect bind:value {...rest}>
  {@render first?.()}
  {#each TIERS as t (t)}
    <option value={String(t)}>{t}. {tierLabel(t)}</option>
  {/each}
</NativeSelect>
