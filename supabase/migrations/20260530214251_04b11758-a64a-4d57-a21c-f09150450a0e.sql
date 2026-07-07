-- Default all new users to Alpha (plus) tier
CREATE OR REPLACE FUNCTION public.tg_create_default_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
  insert into public.user_subscriptions (user_id, tier, status)
  values (new.id, 'plus', 'active')
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

-- Backfill: upgrade all existing free users to Alpha
UPDATE public.user_subscriptions
SET tier = 'plus', status = 'active', updated_at = now()
WHERE tier = 'free';