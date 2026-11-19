/* @name InsertArtistSuggestion */
INSERT INTO artist_suggestions
  (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, note)
VALUES
  (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier, :note)
RETURNING id;

/* @name ListArtistSuggestions */
SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier, s.note,
  s.status, s.created_at, a.username AS "username?"
FROM artist_suggestions s
LEFT JOIN accounts a ON a.player_id = s.player_id
WHERE s.status = :status!
ORDER BY s.created_at DESC
LIMIT :limit!;

/* @name SetArtistSuggestionStatus */
UPDATE artist_suggestions
SET status = :status!
WHERE id = :id!
RETURNING id;
