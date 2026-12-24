alter table public.judoquiz_accounts
  add column email_verified_at timestamptz,
  add column pending_email text check(pending_email=lower(btrim(pending_email)) and char_length(pending_email)<=254);
grant update(email_verified_at,pending_email) on public.judoquiz_accounts to judoquiz_app;

create table public.jq_email_verify(
  account_id uuid primary key references public.judoquiz_accounts on delete cascade,
  digest text unique not null,
  address text not null,
  expires timestamptz not null
);
revoke all on public.jq_email_verify from public;
grant select,insert,update,delete on public.jq_email_verify to judoquiz_app;

-- Existing addresses lack evidence of ownership. Require verification before
-- recovery and a new sign-in under the shorter session lifetime.
delete from public.jq_reset;
delete from public.judoquiz_sessions;
