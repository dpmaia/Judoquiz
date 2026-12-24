create table public.jq_email_deliveries (
  id bigint generated always as identity primary key,
  reserved_at timestamptz not null
);
create index jq_email_deliveries_reserved_at on public.jq_email_deliveries(reserved_at);
revoke all on public.jq_email_deliveries from public, judoquiz_app;

-- Serialize reservations across every API instance. Rolling windows are
-- conservative with respect to the current Resend Free plan's reset times.
create function public.jq_reserve_email_delivery() returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare
  reserved timestamptz;
begin
  perform pg_advisory_xact_lock(604172, 2);
  reserved := clock_timestamp();
  delete from public.jq_email_deliveries where reserved_at < reserved-interval '31 days';
  if (
    select count(*) >= 3000
      or count(*) filter (where reserved_at >= reserved-interval '24 hours') >= 100
      or count(*) filter (where reserved_at >= reserved-interval '1 second') >= 10
    from public.jq_email_deliveries
  ) then
    return false;
  end if;
  insert into public.jq_email_deliveries(reserved_at) values(reserved);
  return true;
end;
$$;
revoke all on function public.jq_reserve_email_delivery() from public;
grant execute on function public.jq_reserve_email_delivery() to judoquiz_app;
