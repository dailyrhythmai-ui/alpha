create table if not exists public.dr_user_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text,
  display_name text,
  first_name text,
  phone_number text,
  home_postcode text,
  home_location text,
  work_postcode text,
  work_location text,
  timezone text,
  locale text,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dr_user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  question_key text not null,
  question_order integer not null,
  section text not null,
  question_text text not null,
  answer jsonb not null default 'null'::jsonb,
  source text not null check (source in ('manual', 'voice')),
  response_type text not null,
  output_field text,
  output_target text,
  category text,
  routine_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, question_key)
);

create table if not exists public.dr_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.dr_question_sets (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  version integer not null,
  name text not null,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (key, version)
);

create table if not exists public.dr_question_definitions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  prompt text not null,
  response_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  output_mapping jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.dr_question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.dr_question_definitions(id) on delete cascade,
  value text not null,
  label text not null,
  order_index integer not null,
  metadata jsonb not null default '{}'::jsonb,
  unique (question_id, value)
);

create table if not exists public.dr_question_set_items (
  id uuid primary key default gen_random_uuid(),
  question_set_id uuid not null references public.dr_question_sets(id) on delete cascade,
  question_id uuid not null references public.dr_question_definitions(id) on delete cascade,
  order_index integer not null,
  conditional_logic jsonb,
  required boolean not null default true,
  unique (question_set_id, question_id)
);

create or replace function public.dr_update_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists dr_user_profiles_updated_at on public.dr_user_profiles;
create trigger dr_user_profiles_updated_at
before update on public.dr_user_profiles
for each row execute function public.dr_update_updated_at();

drop trigger if exists dr_user_preferences_updated_at on public.dr_user_preferences;
create trigger dr_user_preferences_updated_at
before update on public.dr_user_preferences
for each row execute function public.dr_update_updated_at();

alter table public.dr_user_profiles enable row level security;
alter table public.dr_user_preferences enable row level security;
alter table public.dr_audit_log enable row level security;
alter table public.dr_question_sets enable row level security;
alter table public.dr_question_definitions enable row level security;
alter table public.dr_question_options enable row level security;
alter table public.dr_question_set_items enable row level security;

create policy "Users can view their own Daily Rhythm profile"
on public.dr_user_profiles for select to authenticated
using (auth.uid() = user_id);

create policy "Users can create their own Daily Rhythm profile"
on public.dr_user_profiles for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own Daily Rhythm profile"
on public.dr_user_profiles for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can view their own Daily Rhythm preferences"
on public.dr_user_preferences for select to authenticated
using (auth.uid() = user_id);

create policy "Users can create their own Daily Rhythm preferences"
on public.dr_user_preferences for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own Daily Rhythm preferences"
on public.dr_user_preferences for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can view their own Daily Rhythm audit events"
on public.dr_audit_log for select to authenticated
using (auth.uid() = user_id);

create policy "Users can create their own Daily Rhythm audit events"
on public.dr_audit_log for insert to authenticated
with check (auth.uid() = user_id);

create policy "Question sets are readable"
on public.dr_question_sets for select
using (true);

create policy "Question definitions are readable"
on public.dr_question_definitions for select
using (true);

create policy "Question options are readable"
on public.dr_question_options for select
using (true);

create policy "Question set items are readable"
on public.dr_question_set_items for select
using (true);

create index if not exists idx_dr_user_profiles_user_id on public.dr_user_profiles(user_id);
create index if not exists idx_dr_user_preferences_user_id on public.dr_user_preferences(user_id);
create index if not exists idx_dr_user_preferences_user_order on public.dr_user_preferences(user_id, question_order);
create index if not exists idx_dr_question_sets_key_version on public.dr_question_sets(key, version);
create index if not exists idx_dr_question_definitions_key on public.dr_question_definitions(key);
create index if not exists idx_dr_question_set_items_order on public.dr_question_set_items(question_set_id, order_index);

with qs as (
  insert into public.dr_question_sets (key, version, name, description, metadata)
  values ('onboarding_core_v1', 1, 'Onboarding Core v1', 'Daily Rhythm standalone onboarding question database', '{"product":"daily-rhythm"}'::jsonb)
  on conflict (key, version) do update set name = excluded.name, description = excluded.description, metadata = excluded.metadata
  returning id
), defs as (
  insert into public.dr_question_definitions (key, prompt, response_type, metadata, output_mapping)
  values
    ('onb_first_name', 'What should we call you?', 'text', '{"section":"Identity","subtitle":"Your first name or nickname"}'::jsonb, '{"target":"user_profiles","field":"display_name"}'::jsonb),
    ('onb_wake_up_time', 'What time do you usually wake up?', 'text', '{"section":"Wake Up","format":"time"}'::jsonb, '{"target":"user_preferences","field":"wake_up_time","category":"schedule"}'::jsonb),
    ('onb_work_start_time', 'When does your work day start?', 'text', '{"section":"Work","format":"time"}'::jsonb, '{"target":"user_preferences","field":"work_start_time","category":"schedule"}'::jsonb),
    ('onb_hydration_support_enabled', 'Want hydration reminders?', 'boolean', '{"section":"Wellness","subtitle":"We''ll nudge you to drink water regularly"}'::jsonb, '{"target":"user_preferences","field":"hydration_support_enabled","category":"wellness"}'::jsonb),
    ('onb_hydration_frequency', 'How often should we remind you?', 'single_choice', '{"section":"Wellness","subtitle":"This also sets nutrition & activity reminder frequency"}'::jsonb, '{"target":"user_preferences","field":"hydration_frequency","category":"wellness"}'::jsonb),
    ('onb_nutrition_support_enabled', 'Want nutrition support?', 'boolean', '{"section":"Wellness","subtitle":"We''ll help you stay on track with your diet goals"}'::jsonb, '{"target":"user_preferences","field":"nutrition_support_enabled","category":"wellness"}'::jsonb),
    ('onb_nutrition_support', 'What''s your nutrition goal?', 'single_choice', '{"section":"Wellness"}'::jsonb, '{"target":"user_preferences","field":"nutrition_support","category":"wellness"}'::jsonb),
    ('onb_activity_support_enabled', 'Want activity support?', 'boolean', '{"section":"Wellness","subtitle":"We''ll encourage you to move throughout the day"}'::jsonb, '{"target":"user_preferences","field":"activity_support_enabled","category":"wellness"}'::jsonb),
    ('onb_activity_support', 'What''s your activity goal?', 'single_choice', '{"section":"Wellness"}'::jsonb, '{"target":"user_preferences","field":"activity_support","category":"wellness"}'::jsonb),
    ('onb_stress_time_of_day', 'When do you usually feel most stressed?', 'text', '{"section":"Wellness","format":"time"}'::jsonb, '{"target":"user_preferences","field":"stress_time_of_day","category":"wellness"}'::jsonb),
    ('onb_wind_down_time', 'When do you start winding down?', 'text', '{"section":"Wind Down","format":"time"}'::jsonb, '{"target":"user_preferences","field":"wind_down_time","category":"schedule"}'::jsonb),
    ('onb_sleep_time', 'When do you go to sleep?', 'text', '{"section":"Wind Down","format":"time"}'::jsonb, '{"target":"user_preferences","field":"sleep_time","category":"schedule"}'::jsonb),
    ('onb_daily_checkin_enabled', 'Enable daily check-in?', 'boolean', '{"section":"Checkins","subtitle":"A quick daily pulse on how you''re doing"}'::jsonb, '{"target":"user_routines","routine_key":"daily_checkin","field":"enabled"}'::jsonb),
    ('onb_daily_checkin_support', 'What would you like to check in on?', 'single_choice', '{"section":"Checkins"}'::jsonb, '{"target":"user_routines","routine_key":"daily_checkin","field":"support"}'::jsonb),
    ('onb_daily_checkin_delivery', 'How should we reach you?', 'single_choice', '{"section":"Checkins"}'::jsonb, '{"target":"user_routines","routine_key":"daily_checkin","field":"delivery"}'::jsonb),
    ('onb_daily_checkin_time', 'What time works best?', 'text', '{"section":"Checkins","format":"time"}'::jsonb, '{"target":"user_routines","routine_key":"daily_checkin","field":"time"}'::jsonb)
  on conflict (key) do update set prompt = excluded.prompt, response_type = excluded.response_type, metadata = excluded.metadata, output_mapping = excluded.output_mapping
  returning id, key
), all_defs as (
  select id, key from defs
  union
  select id, key from public.dr_question_definitions where key in (
    'onb_first_name','onb_wake_up_time','onb_work_start_time','onb_hydration_support_enabled','onb_hydration_frequency','onb_nutrition_support_enabled','onb_nutrition_support','onb_activity_support_enabled','onb_activity_support','onb_stress_time_of_day','onb_wind_down_time','onb_sleep_time','onb_daily_checkin_enabled','onb_daily_checkin_support','onb_daily_checkin_delivery','onb_daily_checkin_time'
  )
), items as (
  select * from (values
    ('onb_first_name', 0, null::jsonb),
    ('onb_wake_up_time', 1, null::jsonb),
    ('onb_work_start_time', 2, null::jsonb),
    ('onb_hydration_support_enabled', 3, null::jsonb),
    ('onb_hydration_frequency', 4, '{"field":"onb_hydration_support_enabled","op":"eq","value":true}'::jsonb),
    ('onb_nutrition_support_enabled', 5, null::jsonb),
    ('onb_nutrition_support', 6, '{"field":"onb_nutrition_support_enabled","op":"eq","value":true}'::jsonb),
    ('onb_activity_support_enabled', 7, null::jsonb),
    ('onb_activity_support', 8, '{"field":"onb_activity_support_enabled","op":"eq","value":true}'::jsonb),
    ('onb_stress_time_of_day', 9, null::jsonb),
    ('onb_wind_down_time', 10, null::jsonb),
    ('onb_sleep_time', 11, null::jsonb),
    ('onb_daily_checkin_enabled', 12, null::jsonb),
    ('onb_daily_checkin_support', 13, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb),
    ('onb_daily_checkin_delivery', 15, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb),
    ('onb_daily_checkin_time', 16, '{"field":"onb_daily_checkin_enabled","op":"eq","value":true}'::jsonb)
  ) as v(key, order_index, conditional_logic)
)
insert into public.dr_question_set_items (question_set_id, question_id, order_index, conditional_logic, required)
select qs.id, all_defs.id, items.order_index, items.conditional_logic, true
from qs cross join items join all_defs on all_defs.key = items.key
on conflict (question_set_id, question_id) do update set order_index = excluded.order_index, conditional_logic = excluded.conditional_logic, required = excluded.required;

with option_rows as (
  select * from (values
    ('onb_hydration_frequency','1_hour','1 hour',0),
    ('onb_hydration_frequency','2_hours','2 hours',1),
    ('onb_hydration_frequency','3_hours','3 hours',2),
    ('onb_hydration_frequency','4_hours','4 hours',3),
    ('onb_hydration_frequency','6_hours','6 hours',4),
    ('onb_hydration_frequency','12_hours','12 hours',5),
    ('onb_nutrition_support','more_vegetables','More vegetables',0),
    ('onb_nutrition_support','less_carbohydrates','Less carbohydrates',1),
    ('onb_nutrition_support','less_sugar','Less sugar',2),
    ('onb_nutrition_support','more_protein','More protein',3),
    ('onb_nutrition_support','smaller_portions','Smaller portions',4),
    ('onb_nutrition_support','eat_less_junk','Eat less junk',5),
    ('onb_activity_support','gain_weight','Gain weight',0),
    ('onb_activity_support','stay_active','Stay active',1),
    ('onb_activity_support','lose_weight','Lose weight',2),
    ('onb_daily_checkin_support','general_check','General check',0),
    ('onb_daily_checkin_support','mood_check','Mood check',1),
    ('onb_daily_checkin_support','reflection','Reflection',2),
    ('onb_daily_checkin_delivery','notification','Notification',0),
    ('onb_daily_checkin_delivery','message','Message',1),
    ('onb_daily_checkin_delivery','whatsapp','WhatsApp',2),
    ('onb_daily_checkin_delivery','call','Call',3)
  ) as v(question_key, value, label, order_index)
)
insert into public.dr_question_options (question_id, value, label, order_index)
select d.id, option_rows.value, option_rows.label, option_rows.order_index
from option_rows join public.dr_question_definitions d on d.key = option_rows.question_key
on conflict (question_id, value) do update set label = excluded.label, order_index = excluded.order_index;