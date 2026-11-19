-- Up Migration

-- Admins review players' submissions in the app. Granted by hand, in SQL:
--   update accounts set is_admin = true where lower(username) = lower('…');
alter table accounts add column is_admin boolean not null default false;

-- Reviewing: each status's suggestions, newest first.
create index artist_suggestions_status_idx on artist_suggestions (status, created_at desc);

-- Down Migration

drop index artist_suggestions_status_idx;
alter table accounts drop column is_admin;
