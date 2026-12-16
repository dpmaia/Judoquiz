-- The API role still has no UPDATE privilege on judoquiz_accounts.role.
alter table public.jq_audit add column reason text;
create function public.jq_admin_access(actor_id uuid, subject_id uuid, enabled boolean, justification text)
returns void language plpgsql security definer set search_path=pg_catalog as $$
begin
  perform pg_advisory_xact_lock(604172, 2);
  if actor_id = subject_id or enabled is null or justification is null
      or char_length(btrim(justification)) not between 1 and 500
      or not exists(select 1 from public.judoquiz_accounts
                    where id=actor_id and role='admin' and not suspended for update) then
    raise insufficient_privilege;
  end if;
  update public.judoquiz_accounts set role=case when enabled then 'admin' else 'user' end
    where id=subject_id and not suspended and (role='admin') <> enabled;
  if not found then raise exception 'Invalid role change' using errcode='22023'; end if;
  delete from public.judoquiz_sessions where account_id=subject_id;
  insert into public.jq_audit(actor,target,action,reason)
    values(actor_id,subject_id,case when enabled then 'Concedeu administração' else 'Revogou administração' end,btrim(justification));
end $$;
revoke all on function public.jq_admin_access(uuid,uuid,boolean,text) from public;
grant execute on function public.jq_admin_access(uuid,uuid,boolean,text) to judoquiz_app;

create table public.jq_editorial (
  id text primary key,
  question jsonb not null check(jsonb_typeof(question)='object'),
  author uuid references public.judoquiz_accounts on delete set null,
  updated_at timestamptz not null default now()
);
create index jq_editorial_author on public.jq_editorial(author);
alter table public.jq_marks
  add column report_id uuid unique default gen_random_uuid(),
  add column decision text check(decision in ('review','keep')),
  add column note text;
grant select,insert,update,delete on public.jq_editorial to judoquiz_app;
