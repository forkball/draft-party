import { onMount } from "svelte";

/**
 * Whether the component has hydrated. A prerendered or server-rendered form
 * stays off until then, since what's typed or tapped before would be lost.
 * Call it while the component sets up.
 */
export function hydration(): { readonly done: boolean } {
  let done = $state(false);
  onMount(() => {
    done = true;
  });
  return {
    get done() {
      return done;
    },
  };
}
