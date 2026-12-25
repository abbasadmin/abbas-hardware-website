-- Run in the Supabase SQL Editor before deploying product descriptions.
alter table public.products add column if not exists description text;
