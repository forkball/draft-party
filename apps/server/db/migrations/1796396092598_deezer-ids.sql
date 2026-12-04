-- Up Migration

-- Each artist's Deezer artist ID, where players hear a sample of them: the import's (from
-- artists.yml), and an admin's when the import's is wrong or missing. Like the other columns,
-- an import only writes its own, so it never undoes an admin's fix.
alter table artists add column import_deezer_id bigint check (import_deezer_id > 0);
alter table artists add column deezer_id bigint check (deezer_id > 0);

-- Down Migration

alter table artists drop column deezer_id;
alter table artists drop column import_deezer_id;
