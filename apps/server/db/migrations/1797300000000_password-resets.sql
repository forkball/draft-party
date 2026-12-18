-- Up Migration

-- "Forgot your password?" links. Only the SHA-256 of a link's token is kept: the
-- token itself is in the email and nowhere else, so reading this table can't
-- reset anyone's password. The rules are in src/accounts/reset-tokens.ts.
create table password_reset_tokens (
  id bigint generated always as identity primary key,
  player_id uuid not null references accounts (player_id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

-- For the per-account cap on links sent.
create index password_reset_tokens_player_id_idx on password_reset_tokens (player_id, created_at);

alter table password_reset_tokens enable row level security;

-- Down Migration

drop table password_reset_tokens;
