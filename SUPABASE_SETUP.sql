-- Indra MART initial database setup for the NEW Supabase project.
-- Review and run this in Supabase SQL Editor. It creates tables/policies/bucket.
-- Do not run in an old/production project unless you have confirmed it is the intended project.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('admin','customer')),
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_hi text,
  category text not null,
  brand text,
  pack_size text,
  unit text not null default 'PC',
  selling_type text not null default 'unit',
  base_unit_grams integer not null default 1000 check (base_unit_grams > 0),
  description text,
  description_en text,
  image_url text,
  price numeric(12,2),
  stock numeric(12,3) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references auth.users(id) on delete set null,
  customer_name text,
  phone text,
  address text,
  total_amount numeric(12,2) not null default 0,
  status text not null default 'pending',
  payment_method text,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(12,3) not null default 1,
  unit_price numeric(12,2),
  line_total numeric(12,2),
  created_at timestamptz not null default now()
);

create table if not exists public.store_controls (
  id integer primary key check (id = 1),
  accepting_orders boolean not null default true,
  accepting_cod boolean not null default true,
  accepting_upi boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.store_controls(id) values (1) on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.store_controls enable row level security;

-- Helper: only users with an admin profile can manage store data.
create or replace function public.is_indra_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;
revoke all on function public.is_indra_admin() from public;
grant execute on function public.is_indra_admin() to anon, authenticated;

drop policy if exists "profile read own or admin" on public.profiles;
create policy "profile read own or admin" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_indra_admin());

drop policy if exists "public read categories" on public.categories;
create policy "public read categories" on public.categories for select to anon, authenticated using (true);
drop policy if exists "admin manage categories" on public.categories;
create policy "admin manage categories" on public.categories for all to authenticated
using (public.is_indra_admin()) with check (public.is_indra_admin());

drop policy if exists "public read active products" on public.products;
create policy "public read active products" on public.products for select to anon, authenticated
using (is_active = true or public.is_indra_admin());
drop policy if exists "admin manage products" on public.products;
create policy "admin manage products" on public.products for all to authenticated
using (public.is_indra_admin()) with check (public.is_indra_admin());

drop policy if exists "customer create orders" on public.orders;
create policy "customer create orders" on public.orders for insert to anon, authenticated
with check (true);
drop policy if exists "admin read orders" on public.orders;
create policy "admin read orders" on public.orders for select to authenticated
using (public.is_indra_admin());
drop policy if exists "admin update orders" on public.orders;
create policy "admin update orders" on public.orders for update to authenticated
using (public.is_indra_admin()) with check (public.is_indra_admin());

drop policy if exists "customer add order items" on public.order_items;
create policy "customer add order items" on public.order_items for insert to anon, authenticated
with check (true);
drop policy if exists "admin read order items" on public.order_items;
create policy "admin read order items" on public.order_items for select to authenticated
using (public.is_indra_admin());

drop policy if exists "public read store controls" on public.store_controls;
create policy "public read store controls" on public.store_controls for select to anon, authenticated using (true);
drop policy if exists "admin manage store controls" on public.store_controls;
create policy "admin manage store controls" on public.store_controls for all to authenticated
using (public.is_indra_admin()) with check (public.is_indra_admin());

-- Storage bucket for product images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "public view product images" on storage.objects;
create policy "public view product images" on storage.objects for select to anon, authenticated
using (bucket_id = 'product-images');
drop policy if exists "admin upload product images" on storage.objects;
create policy "admin upload product images" on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and public.is_indra_admin());
drop policy if exists "admin update product images" on storage.objects;
create policy "admin update product images" on storage.objects for update to authenticated
using (bucket_id = 'product-images' and public.is_indra_admin())
with check (bucket_id = 'product-images' and public.is_indra_admin());
drop policy if exists "admin delete product images" on storage.objects;
create policy "admin delete product images" on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and public.is_indra_admin());

grant select on public.categories, public.products, public.store_controls to anon, authenticated;
grant insert on public.orders, public.order_items to anon, authenticated;
grant select, insert, update, delete on public.categories, public.products, public.store_controls to authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;

-- ADMIN BOOTSTRAP (manual):
-- 1) Create your admin user in Supabase Dashboard > Authentication > Users.
-- 2) Copy that user's UUID.
-- 3) Run this statement after replacing UUID:
-- insert into public.profiles(id, role, full_name)
-- values ('PASTE_AUTH_USER_UUID_HERE', 'admin', 'Indra MART Admin')
-- on conflict (id) do update set role='admin', full_name=excluded.full_name;
--
-- Important: Never expose service_role / sb_secret keys in GitHub or browser code.
