create table if not exists users (
  id text primary key,
  provider text not null,
  provider_id text not null,
  name text not null,
  handle text,
  avatar_url text,
  chips integer not null default 2500,
  last_claim_date text,
  wallet_address text,
  wallet_key_enc text,
  connected_wallet text,
  created_at timestamptz not null default now(),
  unique (provider, provider_id)
);

create table if not exists sessions (
  id text primary key,
  user_id text not null references users(id),
  expires_at timestamptz not null
);

create table if not exists tables (
  id text primary key,
  code text not null unique,
  host_id text not null references users(id),
  state_json text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists invites (
  id text primary key,
  table_id text not null references tables(id),
  code text not null,
  invited_handle text,
  created_by text not null references users(id),
  created_at timestamptz not null default now()
);

create table if not exists oauth_states (
  id text primary key,
  provider text not null,
  verifier text,
  created_at timestamptz not null default now()
);
