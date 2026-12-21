/** Where samples come from, as the API's `SAMPLE_SOURCE` picks. */
export const SAMPLE_SOURCES = ["deezer", "itunes"] as const;
export type SampleSource = (typeof SAMPLE_SOURCES)[number];

/** The site each source's track links go to, for credit. */
export const SAMPLE_SITES: Record<SampleSource, string> = {
  deezer: "Deezer",
  itunes: "Apple Music",
};

/**
 * `GET /api/artists/:id/sample`: the 30-second preview of the artist's top track. Deezer's
 * links expire after a few minutes, so ask for one when it's about to play.
 */
export interface SampleTrack {
  /** The audio: an MP3 from Deezer, an AAC file from iTunes. */
  previewUrl: string;
  /** The track's title. */
  track: string;
  /** The track's page on the source's site, for credit. */
  trackUrl: string;
  source: SampleSource;
}

export interface ArtistSample extends SampleTrack {
  /** Their next top tracks with a preview, to play when this one ends, so a long auction isn't silent. */
  next: SampleTrack[];
}
