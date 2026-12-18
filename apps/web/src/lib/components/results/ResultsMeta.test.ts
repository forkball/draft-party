// @vitest-environment node
import type { ResultsResponse } from "@draft/api";
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";
import ResultsMeta from "./ResultsMeta.svelte";
import ResultsView from "./ResultsView.svelte";
import { SITE_DESCRIPTION } from "../../site/meta.ts";
import { resultsResponse } from "../../fixtures/api.ts";

// What the results page sends with JavaScript off, or to a chat app fetching a
// link preview: the page is these two components, rendered on the server.

const results = (votingAudience: ResultsResponse["votingAudience"]) =>
  resultsResponse({ votingAudience });

const never = () => new Promise<ResultsResponse>(() => {});

function page(data: { access: "public" | "players_only"; results: ResultsResponse | null }) {
  const props = { code: "K7MPQ2", ...data };
  return {
    head: render(ResultsMeta, { props }).head,
    body: render(ResultsView, { props: { ...props, load: never } }).body,
  };
}

describe.each(["link", "public"] as const)("a %s room", (audience) => {
  const { head, body } = page({ access: "public", results: results(audience) });

  test("has the lineups in the page", () => {
    expect(body).toContain("Radiohead");
    expect(body).toContain("Blur");
    expect(body).toContain("Spent $20 · $10 left");
  });

  test("has a title and og tags", () => {
    expect(head).toContain("<title>Lineups · Room K7MPQ2 · Draft Party</title>");
    expect(head).toContain('property="og:title" content="The lineups are in · Draft Party"');
    expect(head).toContain(`property="og:description" content="${SITE_DESCRIPTION}"`);
    // Neither players nor artists: outside voters mustn't see whose lineup is whose.
    expect(head).not.toContain("Ana");
    expect(head).not.toContain("Radiohead");
  });
});

test("noindex for link rooms, not for public ones", () => {
  expect(page({ access: "public", results: results("link") }).head).toContain(
    '<meta name="robots" content="noindex"',
  );
  expect(page({ access: "public", results: results("public") }).head).not.toContain("noindex");
});

test("a players-only room renders a shell, with noindex and the site's description", () => {
  const { head, body } = page({ access: "players_only", results: null });
  expect(head).toContain('<meta name="robots" content="noindex"');
  expect(head).toContain(`property="og:description" content="${SITE_DESCRIPTION}"`);
  expect(body).toContain("Loading the lineups");
  expect(body).not.toContain("Radiohead");
});
