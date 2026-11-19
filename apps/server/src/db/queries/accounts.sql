/* @name FindAccountByPlayerId */
SELECT player_id, username, email, password_hash, display_name, is_admin
FROM accounts
WHERE player_id = :player_id!;

/* @name FindAccountByLogin */
SELECT player_id, username, email, password_hash, display_name, is_admin
FROM accounts
WHERE email = lower(:login!) OR lower(username) = lower(:login!);

/* @name InsertAccount */
INSERT INTO accounts (player_id, username, email, password_hash)
VALUES (:player_id!, :username!, :email!, :password_hash!)
RETURNING player_id, username, email, password_hash, display_name, is_admin;

/* @name UpdatePasswordHash */
UPDATE accounts
SET password_hash = :password_hash!
WHERE player_id = :player_id!;

/* @name UpdateDisplayName */
UPDATE accounts
SET display_name = :display_name
WHERE player_id = :player_id!
RETURNING player_id, username, email, password_hash, display_name, is_admin;
