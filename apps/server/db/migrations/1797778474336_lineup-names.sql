-- Up Migration

-- The name a player gives their lineup (their festival) while naming is open, between the
-- draft and the vote. Optional, so null if they skip it. LineupNameSchema in @draft/api
-- holds the rules; the check only keeps an empty name out, which reads as no name.
alter table room_players add column lineup_name text
  check (char_length(lineup_name) > 0);

-- When the player saved or skipped their name. Naming ends early once every player has.
alter table room_players add column named_at timestamptz;

-- When the vote opens: naming runs from the end of the draft until then, and the voting
-- window counts from it. Rooms voted on before naming opened voting as the draft ended.
alter table rooms add column voting_opens_at timestamptz;

update rooms set voting_opens_at = draft_completed_at where status in ('voting', 'closed');

alter table rooms add constraint rooms_voting_has_opens_at
  check (status not in ('voting', 'closed') or voting_opens_at is not null);

-- Down Migration

alter table rooms drop constraint rooms_voting_has_opens_at;
alter table rooms drop column voting_opens_at;
alter table room_players drop column named_at;
alter table room_players drop column lineup_name;
