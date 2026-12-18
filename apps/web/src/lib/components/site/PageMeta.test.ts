// @vitest-environment node
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { SITE_DESCRIPTION } from "#lib/site/meta.ts";
import PageMeta from "./PageMeta.svelte";

const head = (props: { title: string; cardTitle?: string; noindex?: boolean }) =>
  render(PageMeta, { props }).head;

test("a page gets a large card with the site's description and an absolute image URL", () => {
  const html = head({ title: "Room K7MPQ2 · Draft Party" });
  expect(html).toContain("<title>Room K7MPQ2 · Draft Party</title>");
  expect(html).toContain('property="og:title" content="Room K7MPQ2 · Draft Party"');
  expect(html).toContain(`property="og:description" content="${SITE_DESCRIPTION}"`);
  expect(html).toContain(`name="description" content="${SITE_DESCRIPTION}"`);
  expect(html).toContain('property="og:site_name" content="Draft Party"');
  expect(html).toMatch(/property="og:image" content="https?:\/\/[^"]+\/og\.png"/);
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
  expect(html).not.toContain("noindex");
});

test("the card can have its own title", () => {
  const html = head({ title: "Room K7MPQ2 · Draft Party", cardTitle: "You're invited" });
  expect(html).toContain("<title>Room K7MPQ2 · Draft Party</title>");
  expect(html).toContain(`property="og:title" content="You're invited"`);
});

test("noindex when asked", () => {
  expect(head({ title: "Draft Party", noindex: true })).toContain(
    '<meta name="robots" content="noindex"',
  );
});
