<script lang="ts">
  import { hydration } from "../forms/hydration.svelte.ts";

  // Shows what `hydration` says, for its tests.
  const hydrated = hydration();
</script>

<p>{hydrated.done ? "hydrated" : "not yet"}</p>
