-- Enable pg_cron and pg_net for scheduled support reminder dispatch.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;