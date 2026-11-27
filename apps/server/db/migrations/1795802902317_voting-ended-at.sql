-- Up Migration

-- Closing voting always sets voting_closed_at, so a 'closed' status says
-- nothing the timestamp doesn't. The constraint keeps it that way, so
-- voting_ended_at below can go by the timestamps alone. Any room closed without
-- one gets the time its window ended instead.
update rooms
set voting_closed_at = coalesce(voting_closes_at, draft_completed_at, created_at)
where status = 'closed' and voting_closed_at is null;

alter table rooms add constraint rooms_closed_has_voting_closed_at
  check (status <> 'closed' or voting_closed_at is not null);

-- The one definition of when a room's vote ends: when the owner closed it, or
-- else when the window runs out. Null while there's no vote yet. Voting is
-- closed once this is at or before now. Every query that needs the rule calls
-- this, and the server reads its result rather than working it out again.
create function voting_ended_at(r rooms) returns timestamptz
language sql immutable parallel safe
return coalesce(r.voting_closed_at, r.voting_closes_at);

-- Down Migration

drop function voting_ended_at(rooms);

alter table rooms drop constraint rooms_closed_has_voting_closed_at;
