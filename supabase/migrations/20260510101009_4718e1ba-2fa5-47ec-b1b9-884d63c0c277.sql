create table public.user_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  organisation_id uuid,
  tier text not null default 'free' check (tier in ('free','plus','pro','ultra')),
  status text not null default 'active' check (status in ('active','canceled','past_due')),
  current_period_end timestamptz,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_subscriptions enable row level security;

create policy "Users view own subscription"
  on public.user_subscriptions
  for select
  using (auth.uid() = user_id);

create trigger trg_user_subscriptions_updated_at
  before update on public.user_subscriptions
  for each row execute function public.update_updated_at();

create or replace function public.tg_create_default_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_subscriptions (user_id, tier, status)
  values (new.id, 'free', 'active')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger trg_auth_user_default_subscription
  after insert on auth.users
  for each row execute function public.tg_create_default_subscription();

insert into public.user_subscriptions (user_id, tier, status)
select id, 'free', 'active' from auth.users
on conflict (user_id) do nothing;