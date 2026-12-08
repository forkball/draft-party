/* @name InsertArtistSuggestion */
INSERT INTO artist_suggestions
  (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, current_genres,
    suggested_genres, note)
VALUES
  (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier,
    :current_genres, :suggested_genres, :note)
RETURNING id;

/* @name ListArtistSuggestions */
SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier,
  s.current_genres, s.suggested_genres, s.note, s.status, s.created_at, a.username AS "username?"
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

/* @name GetArtistSuggestionForUpdate */
SELECT id, kind, artist_id, artist_name, suggested_tier, suggested_genres, status
FROM artist_suggestions
WHERE id = :id!
FOR UPDATE;

/* @name ListCatalogEditsToCarryOver */
SELECT e.suggestion_id, e.kind, e.artist_id, e.name, e.tier, s.artist_name AS "suggested_name?"
FROM catalog_edits e
JOIN artist_suggestions s ON s.id = e.suggestion_id
ORDER BY e.id;

/* @name LatestCatalogImport */
SELECT hash FROM catalog_imports ORDER BY id DESC LIMIT 1;

/* @name InsertCatalogImport */
INSERT INTO catalog_imports (hash, artists) VALUES (:hash!, :artists!);

/* @name UpsertImportedArtists */
INSERT INTO artists
  (id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check,
    import_years, imported)
SELECT a.id, a.name, a.listeners, a.genres, a.deezer, a.deezer_check, a.years, true
FROM jsonb_to_recordset(:artists!)
  AS a (id text, name text, listeners bigint, genres text[], deezer bigint, deezer_check text,
    years int[])
ON CONFLICT (id) DO UPDATE SET
  lastfm_name = excluded.lastfm_name,
  listeners = excluded.listeners,
  lastfm_genres = excluded.lastfm_genres,
  import_deezer_id = excluded.import_deezer_id,
  import_deezer_check = excluded.import_deezer_check,
  import_years = excluded.import_years,
  imported = true,
  listeners_stale = false;

/* @name UnlistArtistsNotIn */
UPDATE artists SET imported = false
WHERE imported AND NOT (id = ANY (:ids!::text[]));

/* @name ListArtistRows */
SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,
  import_years, name, genres, decades, tier, deezer_id, added, removed
FROM artists;

/* @name GetArtistRowForUpdate */
SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,
  import_years, name, genres, decades, tier, deezer_id, added, removed
FROM artists
WHERE id = :id!
FOR UPDATE;

/* @name InsertArtist */
INSERT INTO artists (id, lastfm_name, name)
VALUES (:id!, :lastfm_name, :name)
ON CONFLICT (id) DO NOTHING;

/* @name UpdateArtistFields */
UPDATE artists
SET name = :name, genres = :genres, decades = :decades, tier = :tier, deezer_id = :deezerId, added = :added!,
  removed = :removed!
WHERE id = :id!;

/* @name InsertArtistEdit */
INSERT INTO artist_edits (artist_id, player_id, suggestion_id, undoes, changes)
VALUES (:artist_id!, :player_id, :suggestion_id, :undoes, :changes!)
RETURNING id;

/* @name ActiveSuggestionEdits */
-- Each suggestion's edit that still stands: the latest that isn't an undo and hasn't been
-- undone. A suggestion accepted, reopened and accepted again has one per acceptance.
SELECT DISTINCT ON (e.suggestion_id) e.suggestion_id AS "suggestion_id!", e.id, e.artist_id, e.changes
FROM artist_edits e
WHERE e.suggestion_id = ANY (:suggestion_ids!::uuid[])
  AND e.undoes IS NULL
  AND NOT EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id)
ORDER BY e.suggestion_id, e.id DESC;

/* @name ListArtistEdits */
SELECT e.id, e.created_at, e.suggestion_id, e.undoes, e.changes, a.username AS "username?",
  EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id) AS "undone!"
FROM artist_edits e
LEFT JOIN accounts a ON a.player_id = e.player_id
WHERE e.artist_id = :artist_id!
ORDER BY e.id DESC;

/* @name GetArtistDeezerIds */
SELECT deezer_id, import_deezer_id FROM artists WHERE id = :id!;

/* @name SetLookedUpArtist */
UPDATE artists
SET listeners = :listeners!, lastfm_genres = :genres!, import_deezer_id = :deezer,
  import_deezer_check = :deezer_check, listeners_stale = false
WHERE id = :id!;

/* @name ListStaleListeners */
-- Artists whose `listeners` still holds a plain listener count, from before popularity counted
-- scrobbles too.
SELECT id, lastfm_name, name FROM artists WHERE listeners_stale ORDER BY id;

/* @name SetRescoredListeners */
-- Only while still marked: an import or a lookup since has the newer number.
UPDATE artists SET listeners = :listeners!, listeners_stale = false
WHERE id = :id! AND listeners_stale;

/* @name KeepStaleListeners */
-- Last.fm doesn't know them under that name: stop asking, and keep what they had.
UPDATE artists SET listeners_stale = false WHERE id = :id!;

/* @name GetArtistSuggestion */
SELECT kind, artist_name, status FROM artist_suggestions WHERE id = :id!;

/* @name SetArtistYears */
UPDATE artists SET import_years = :years! WHERE id = :id!;

/* @name ListAddedArtistsWithoutYears */
SELECT id FROM artists
WHERE added AND NOT removed AND NOT imported AND import_years = '{}'
  AND coalesce(deezer_id, import_deezer_id) IS NOT NULL
ORDER BY id;
