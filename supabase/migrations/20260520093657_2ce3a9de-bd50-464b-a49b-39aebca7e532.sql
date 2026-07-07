alter table public.user_profiles
  add column if not exists memory_enabled boolean not null default true;