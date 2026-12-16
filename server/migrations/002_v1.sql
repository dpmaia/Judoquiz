-- Preserve the legacy balance, belt, sessions and immutable results.
alter table public.judoquiz_accounts
  add column suspended boolean not null default false,
  add column physical text not null default '',
  add column photo text not null default '';
grant update(suspended,physical,photo) on public.judoquiz_accounts to judoquiz_app;

create table public.jq_profiles(
  account_id uuid primary key references public.judoquiz_accounts on delete cascade,
  id uuid unique not null default gen_random_uuid()
);
insert into public.jq_profiles(account_id) select id from public.judoquiz_accounts;
create function public.jq_profile() returns trigger language plpgsql as $$
begin
  insert into public.jq_profiles(account_id) values(new.id);
  return new;
end $$;
create trigger jq_init after insert on public.judoquiz_accounts for each row execute function public.jq_profile();
grant insert(account_id),select on public.jq_profiles to judoquiz_app;
create table public.jq_teacher(
  account_id uuid primary key references public.judoquiz_accounts on delete cascade,
  details jsonb not null,
  status text not null default 'pending' check(status in ('pending','approved','denied'))
);
create table public.jq_reset(
  account_id uuid primary key references public.judoquiz_accounts on delete cascade,
  digest text unique not null, expires timestamptz not null
);
create table public.jq_classes(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.judoquiz_accounts on delete cascade,
  name text not null, description text not null, belts text not null default '', image text not null default '',
  archived boolean not null default false, code text unique
);
create index jq_owner on public.jq_classes(owner);
create table public.jq_members(
  class_id uuid references public.jq_classes on delete cascade,
  account_id uuid references public.judoquiz_accounts on delete cascade,
  kind text not null check(kind in ('student','assistant')),
  status text not null check(status in ('invited','requested','active','denied')),
  rights boolean[] not null default '{t,t,t,f,t,t,t,f,f,f}' check(cardinality(rights)=10),
  primary key(class_id,account_id)
);
create index jq_member on public.jq_members(account_id);
create table public.jq_transfers(
  class_id uuid primary key references public.jq_classes on delete cascade,
  recipient uuid not null references public.judoquiz_accounts on delete cascade,
  stay boolean not null
);
create index jq_recipient on public.jq_transfers(recipient);
create table public.jq_audit(
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(),
  actor uuid references public.judoquiz_accounts on delete set null,
  target uuid references public.judoquiz_accounts on delete set null,
  resource uuid, action text not null
);
create index jq_events on public.jq_audit(at desc);
create index jq_actor on public.jq_audit(actor);
create index jq_target on public.jq_audit(target);
grant select, insert on public.jq_audit to judoquiz_app;
create table public.jq_bank(
  id text primary key, question jsonb not null, archived boolean not null default false
);
create table public.jq_activities(
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.jq_classes on delete cascade,
  name text not null, rules jsonb not null, deck jsonb not null,
  status text not null default 'draft' check(status in ('draft','published','closed','archived'))
);
create index jq_activity_class on public.jq_activities(class_id);
create table public.jq_recipients(
  activity_id uuid references public.jq_activities on delete cascade,
  account_id uuid references public.judoquiz_accounts on delete cascade,
  primary key(activity_id,account_id)
);
create index jq_person on public.jq_recipients(account_id);
alter table public.judoquiz_attempts
  add column activity_id uuid references public.jq_activities on delete set null,
  add column answers jsonb not null default '{}',
  add column deadline timestamptz,
  add column seen timestamptz not null default now(),
  add column feedback text not null default '';
create index jq_activity_attempt on public.judoquiz_attempts(activity_id,account_id);
create index jq_open on public.judoquiz_attempts(deadline,seen) where completed_at is null;
grant insert(activity_id,deadline),update(answers,deadline,seen,feedback) on public.judoquiz_attempts to judoquiz_app;
create table public.jq_marks(
  attempt_id uuid references public.judoquiz_attempts on delete cascade,
  question_id text, favorite boolean default false, report text default '',
  primary key(attempt_id,question_id)
);
grant select,insert,update,delete on public.jq_teacher,public.jq_reset,public.jq_classes,
  public.jq_members,public.jq_transfers,public.jq_bank,public.jq_activities,public.jq_recipients,
  public.jq_marks to judoquiz_app;
