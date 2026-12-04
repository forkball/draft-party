<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";

  /**
   * A link off the site, in a new tab. `label` is what screen readers add, after the text. The
   * space before it is an entity: a plain one would be dropped, and run the two together.
   */
  let {
    href,
    label = "(opens in a new tab)",
    children,
    ...rest
  }: HTMLAnchorAttributes & { href: string; label?: string; children: Snippet } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- an external link, not a route -->
<a {href} target="_blank" rel="noopener noreferrer" {...rest}
  >{@render children()}&#32;<span class="sr-only">{label}</span></a
>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
