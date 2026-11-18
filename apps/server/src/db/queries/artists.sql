/* @name InsertArtistSuggestion */
INSERT INTO artist_suggestions
  (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, note)
VALUES
  (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier, :note)
RETURNING id;
