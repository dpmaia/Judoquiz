create table public.judoquiz_accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_]{3,32}$'),
  email text not null unique check (email = lower(btrim(email)) and char_length(email) <= 254),
  password_hash text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  grade_id text not null default 'branca',
  score integer not null default 0 check (score >= 0)
);

create table public.judoquiz_sessions (
  token_hash text primary key,
  account_id uuid not null references public.judoquiz_accounts on delete cascade,
  expires_at timestamptz not null
);
create index judoquiz_sessions_account_idx on public.judoquiz_sessions (account_id);

create table public.judoquiz_attempts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.judoquiz_accounts on delete cascade,
  config jsonb not null,
  deck jsonb not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  result jsonb,
  check ((completed_at is null) = (result is null))
);
create index judoquiz_attempts_account_idx on public.judoquiz_attempts (account_id, completed_at desc);

revoke all on public.judoquiz_accounts, public.judoquiz_sessions, public.judoquiz_attempts from public;
grant select, delete on public.judoquiz_accounts to judoquiz_app;
grant insert (username, email, password_hash),
      update (username, email, password_hash, grade_id, score)
  on public.judoquiz_accounts to judoquiz_app;
grant select, insert, delete on public.judoquiz_sessions to judoquiz_app;
grant select, delete on public.judoquiz_attempts to judoquiz_app;
grant insert (account_id, config, deck), update (completed_at, result)
  on public.judoquiz_attempts to judoquiz_app;
