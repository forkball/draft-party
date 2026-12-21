/* @name FindAccountByPlayerId */
SELECT player_id, username, email, password_hash, display_name, color, is_admin
FROM accounts
WHERE player_id = :player_id!;

/* @name FindAccountByLogin */
SELECT player_id, username, email, password_hash, display_name, color, is_admin
FROM accounts
WHERE email = lower(:login!) OR lower(username) = lower(:login!);

/* @name InsertAccount */
INSERT INTO accounts (player_id, username, email, password_hash)
VALUES (:player_id!, :username!, :email!, :password_hash!)
RETURNING player_id, username, email, password_hash, display_name, color, is_admin;

/* @name UpdatePasswordHash */
UPDATE accounts
SET password_hash = :password_hash!
WHERE player_id = :player_id!;

/* @name UpdateAccountProfile */
-- Each field is only changed when its set_ flag is true, so null can clear it.
UPDATE accounts
SET display_name = CASE WHEN :set_display_name! THEN :display_name ELSE display_name END,
  color = CASE WHEN :set_color! THEN :color ELSE color END
WHERE player_id = :player_id!
RETURNING player_id, username, email, password_hash, display_name, color, is_admin;

/* @name LockGuestRooms */
-- Signing in: the rooms in the lobby or finished that the guest played or voted
-- in, locked in one order, so a ballot, a lobby change or a second sign-in can't
-- change them partway through. A draft that started first leaves its room out.
SELECT r.id, r.code, r.status
FROM rooms r
WHERE r.status IN ('lobby', 'voting', 'closed')
  AND (
    EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :guest_player_id!)
    -- An owner hosting from the shared display has no seat.
    OR r.owner_player_id = :guest_player_id!
    OR EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :guest_player_id!)
  )
ORDER BY r.id
FOR UPDATE OF r;

/* @name SelectRoomsWithoutPlayer */
-- Of the locked rooms, those the account has no seat and no ballot in. Run after
-- the lock, so it sees a ballot that committed while it waited. A room the
-- account is already in stays with the guest: two seats don't merge into one.
SELECT r.id
FROM rooms r
WHERE r.id = ANY(:room_ids!)
  AND NOT EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :player_id!)
  AND NOT EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :player_id!);

/* @name MoveRoomOwner */
UPDATE rooms
SET owner_player_id = :to!
WHERE id = ANY(:room_ids!) AND owner_player_id = :from!;

/* @name MoveSeats */
-- The lineup follows the seat (lineup_picks cascades on update).
UPDATE room_players
SET player_id = :to!
WHERE room_id = ANY(:room_ids!) AND player_id = :from!;

/* @name MoveBallots */
-- The guest's own ballots, a player's or the crowd's.
UPDATE ballots
SET voter_player_id = :to!
WHERE room_id = ANY(:room_ids!) AND voter_player_id = :from!;

/* @name MoveRankings */
-- Everyone's ballots name lineups by player ID. A UUID only ever matches itself,
-- so replacing it in the text is exact.
UPDATE ballots
SET ranking = replace(ranking::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
WHERE room_id = ANY(:room_ids!) AND ranking @> jsonb_build_array(CAST(:from! AS text));

/* @name MoveAbstentions */
UPDATE abstentions
SET player_id = :to!
WHERE room_id = ANY(:room_ids!) AND player_id = :from!;

/* @name MoveDraftState */
-- The draft's state and log name players too, so a replay still adds up.
UPDATE room_state
SET state = replace(state::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
WHERE room_id = ANY(:room_ids!) AND strpos(state::text, :from!) > 0;

/* @name MoveDraftEvents */
UPDATE room_events
SET payload = replace(payload::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
WHERE room_id = ANY(:room_ids!) AND strpos(payload::text, :from!) > 0;



/* @name CountRecentResets */
-- Links sent to the account since :since. Only links actually sent are rows, so
-- asking for accounts that don't exist counts toward nothing.
SELECT count(*)::int AS sent
FROM password_reset_tokens
WHERE player_id = :player_id! AND created_at >= :since!;

/* @name InsertResetToken */
INSERT INTO password_reset_tokens (player_id, token_hash, created_at, expires_at)
VALUES (:player_id!, :token_hash!, :created_at!, :expires_at!)
RETURNING id;

/* @name IsResetUsable */
SELECT 1 AS usable
FROM password_reset_tokens
WHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!;

/* @name ClaimResetToken */
-- Spends the link, if it's still good. The conditional update is what holds when
-- the same link is submitted twice at once: only one of them gets a row back.
UPDATE password_reset_tokens
SET used_at = :now!
WHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!
RETURNING player_id;

/* @name ResetPassword */
-- Sets the password and spends every other link still out for the account, so an
-- older email can't undo the change.
WITH spent AS (
  UPDATE password_reset_tokens
  SET used_at = :now!
  WHERE player_id = :player_id! AND used_at IS NULL
)
UPDATE accounts
SET password_hash = :password_hash!
WHERE player_id = :player_id!
RETURNING player_id, username, email, password_hash, display_name, color, is_admin;
