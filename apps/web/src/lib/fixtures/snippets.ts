import { createRawSnippet } from "svelte";

/** A snippet of plain text, for rendering a component that takes `children` in a test. */
export const text = (content: string) =>
  createRawSnippet(() => ({ render: () => `<span>${content}</span>` }));
