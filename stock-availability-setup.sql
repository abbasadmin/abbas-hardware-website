-- Run once in Supabase SQL Editor to enable stock availability.
alter table public.products
 add column if not exists stock_status text not null default 'in_stock'
 check (stock_status in ('in_stock','out_of_stock'));
