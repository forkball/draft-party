/** What link previews say about the site, on pages that don't say something of their own. */
export const SITE_DESCRIPTION =
  "Bid live against your friends to build a music festival lineup, then vote on who drafted best.";

/**
 * The card chat apps show under a shared link. Crawlers need an absolute URL, and a
 * prerendered page has no request to take the origin from, so it's the production site's.
 */
export const PREVIEW_IMAGE = {
  url: new URL("/og.png", __SITE_ORIGIN__).href,
  width: 1200,
  height: 630,
  alt: "Draft Party: bid against your friends for a festival lineup, then vote on the best bill.",
};
