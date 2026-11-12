/* @name FindRoomByCode */
SELECT id, code, owner_guest_id, status, settings, created_at, started_at, draft_completed_at
FROM rooms
WHERE code = :code!;

/* @name InsertRoom */
INSERT INTO rooms (code, owner_guest_id, settings)
VALUES (:code!, :owner_guest_id!, :settings!)
RETURNING id, code, owner_guest_id, status, settings, created_at;
