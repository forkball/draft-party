import { z } from "zod";

/** The name of an artist someone wants added. */
export const ArtistNameSchema = z
  .string()
  .trim()
  .min(1, "can't be empty")
  .max(100, "must be at most 100 characters")
  .regex(/^[^\p{Cc}]*$/u, "can't contain control characters");

/**
 * The artist's name from a link to their page on Last.fm, as in
 * `https://www.last.fm/music/Cameron+Winter`, or null when it isn't one. The link holds the
 * name exactly as Last.fm spells it, accents and all, which is how the API looks them up.
 */
export function lastfmArtistName(text: string): string | null {
  // A host and a path, with or without a scheme. Not `URL`: this package runs in the browser and
  // on the server, and its types include neither.
  const link =
    /^(?:[a-z][a-z\d+.-]*:\/\/)?(?:[^@/?#\s]*@)?([^/?#:\s]+)(?::\d+)?(\/[^?#\s]*)?$/i.exec(
      text.trim(),
    );
  if (!link) return null;
  const host = link[1]!.toLowerCase();
  // last.fm and its subdomains, and the old country sites like lastfm.de.
  if (!/(^|\.)last\.fm$/.test(host) && !/^(www\.)?lastfm\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)) {
    return null;
  }
  // `/music/<name>`, maybe after a language (`/de/music/…`), and past markers like
  // `+noredirect`: a name that starts with "+" is encoded (`%2B44`).
  const segments = (link[2] ?? "").split("/").filter(Boolean);
  const music = segments.indexOf("music");
  const encoded = segments.slice(music + 1).find((segment) => !segment.startsWith("+"));
  if (music === -1 || !encoded) return null;
  try {
    // "+" is a space: a "+" in the name is encoded as %2B.
    const name = encoded.split("+").map(decodeURIComponent).join(" ").trim();
    return name || null;
  } catch {
    return null;
  }
}

/** An artist's name, or a link to their page on Last.fm, which is read for their name. */
export const ArtistNameOrLinkSchema = z
  .string()
  .trim()
  .max(500, "must be at most 500 characters")
  .transform((text) => lastfmArtistName(text) ?? text)
  .pipe(ArtistNameSchema);
