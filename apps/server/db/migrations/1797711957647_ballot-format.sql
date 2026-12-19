-- Up Migration

-- How a room's vote is cast and counted, fixed when its draft ends, so a change
-- to the format rules (ballotFormat in packages/game) leaves votes already held,
-- or under way, as they were. Rooms whose draft has ended get the format they
-- were voted under: head-to-head for two lineups, ranked for more.
alter table rooms add column ballot_format text
  check (ballot_format in ('head_to_head', 'ranked', 'top_picks'));

update rooms r
set ballot_format = case
  when (select count(*) from room_players rp where rp.room_id = r.id) <= 2 then 'head_to_head'
  else 'ranked'
end
where status in ('voting', 'closed');

alter table rooms add constraint rooms_voting_has_ballot_format
  check (status not in ('voting', 'closed') or ballot_format is not null);

-- Down Migration

alter table rooms drop constraint rooms_voting_has_ballot_format;

alter table rooms drop column ballot_format;
