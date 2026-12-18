// @vitest-environment node
import { render } from "svelte/server";
import { expect, test } from "vitest";
import type { VoteApi } from "#lib/voting/ballot.ts";
import ResultsMeta from "../results/ResultsMeta.svelte";
import VoteView from "./VoteView.svelte";
import { resultsResponse } from "../../fixtures/api.ts";

// What the vote page sends with JavaScript off, or to a chat app fetching a link
// preview: the page is these two components, rendered on the server.

const results = resultsResponse();

const never = () => new Promise<never>(() => {});
const api: VoteApi = {
  ballot: never,
  votes: never,
  room: never,
  results: never,
  submit: never,
  abstain: never,
  update: never,
  close: never,
};

test("a link room's vote page has the lineups and og tags in its HTML", () => {
  const title = "Vote on room K7MPQ2 · Draft Party";
  const cardTitle = "Vote on the best lineup · Draft Party";
  const { head } = render(ResultsMeta, { props: { code: "K7MPQ2", results, title, cardTitle } });
  const { body } = render(VoteView, {
    props: { code: "K7MPQ2", access: "public", results, shareUrl: "x", api },
  });

  expect(head).toContain(`<title>${title}</title>`);
  expect(head).toContain(`property="og:title" content="${cardTitle}"`);
  expect(head).toContain('property="og:description" content="Headliners: Radiohead and Blur."');
  expect(head).toContain('<meta name="robots" content="noindex"');
  expect(body).toContain("Vote on room K7MPQ2");
  expect(body).toContain("Radiohead");
  expect(body).toContain("Blur");
  // The ballot needs the guest token, so it loads in the browser.
  expect(body).toContain("Loading the vote");
});

test("a public room's vote page can be indexed", () => {
  const { head } = render(ResultsMeta, {
    props: { code: "K7MPQ2", results: { ...results, votingAudience: "public" }, title: "x" },
  });
  expect(head).not.toContain("noindex");
});
