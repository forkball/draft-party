-- Up Migration

-- A player who signed up. The account is keyed by the player ID, so a guest who
-- signs up keeps their rooms and lineups: nothing moves.
create table accounts (
  player_id uuid primary key,
  -- Shown as typed, unique ignoring case. Never contains "@", so signing in can
  -- tell it apart from an email.
  username text not null check (username ~ '^[A-Za-z0-9._-]{3,16}$'),
  -- Trimmed and lowercased before it's stored. Not verified yet: it's for
  -- recovering the account once there's a way to send email.
  email text not null unique check (email = lower(btrim(email))),
  -- scrypt, with its parameters: scrypt$N=…,r=…,p=…$<salt>$<key>.
  password_hash text not null,
  -- Pre-fills the name when creating or joining a room.
  display_name text,
  created_at timestamptz not null default now()
);

create unique index accounts_username_key on accounts (lower(username));

alter table accounts enable row level security;

-- Down Migration

drop table accounts;
