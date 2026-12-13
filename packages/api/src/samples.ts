/**
 * `GET /api/artists/:id/sample`: the 30-second preview of the artist's top track on Deezer.
 * Deezer's links expire after a few minutes, so ask for one when it's about to play.
 */
export interface SampleTrack {
  /** The MP3. */
  previewUrl: string;
  /** The track's title. */
  track: string;
  /** The track's page on Deezer, for credit. */
  trackUrl: string;
}

export interface ArtistSample extends SampleTrack {
  /** Their next top tracks with a preview, to play when this one ends, so a long auction isn't silent. */
  next: SampleTrack[];
}
