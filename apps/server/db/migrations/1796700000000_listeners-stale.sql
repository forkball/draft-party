-- Up Migration

-- Since the import ranks artists by listeners and scrobbles, `listeners` holds that popularity.
-- Artists the import doesn't have, as admins added them, kept their plain listener count from
-- before, which ranks them far below where they belong. Marked here, the server looks them up
-- again on Last.fm, and the import and admins' lookups clear the mark when they write the
-- column. Re-scoring an artist looked up since is harmless: they get the same number.
alter table artists add column listeners_stale boolean not null default false;
update artists set listeners_stale = true where not imported and listeners is not null;

-- Down Migration

alter table artists drop column listeners_stale;
