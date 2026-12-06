-- Up Migration

-- The decades an admin put an artist in, as each decade's first year (1980 for the 1980s),
-- over those their top tracks' years give: a compilation's date can put a 1950s artist in the
-- 1990s. Null follows the years. Like the other admins' columns, an import never writes it.
alter table artists add column decades int[];

-- Down Migration

alter table artists drop column decades;
