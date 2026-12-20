-- Public directory contains explicitly fictional sample profiles only.
create table public.crew_directory (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null,
  role text not null,
  region text not null,
  experience text not null,
  photo text not null check (photo ~ '^assets/crew-[1-6]\.jpg$'),
  purpose text not null,
  bio text not null,
  tags text[] not null default '{}',
  is_sample boolean not null default true check (is_sample)
);
alter table public.crew_directory enable row level security;
grant select on public.crew_directory to anon, authenticated;
create policy sample_directory_read on public.crew_directory for select to anon, authenticated using (is_sample);

create table public.crew_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  role text not null check (role in ('音響','照明','映像','舞台','その他')),
  region text not null check (region in ('東京','神奈川','大阪','その他')),
  interests text not null default '' check (char_length(interests) <= 100),
  bio text not null default '' check (char_length(bio) <= 500)
);
alter table public.crew_profiles enable row level security;
grant select, insert, update on public.crew_profiles to authenticated;
create policy profile_read_own on public.crew_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy profile_insert_own on public.crew_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy profile_update_own on public.crew_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.crew_saved_profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  directory_id text not null references public.crew_directory(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, directory_id)
);
create index crew_saved_directory_idx on public.crew_saved_profiles(directory_id);
alter table public.crew_saved_profiles enable row level security;
grant select, insert, delete on public.crew_saved_profiles to authenticated;
create policy saved_read_own on public.crew_saved_profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy saved_insert_own on public.crew_saved_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy saved_delete_own on public.crew_saved_profiles for delete to authenticated using ((select auth.uid()) = user_id);

-- Membership verification and financial records are server-controlled.
create table public.crew_billing_accounts (
  user_id uuid primary key references auth.users(id) on delete restrict,
  member_type text check (member_type in ('male','female')),
  verified_at timestamptz,
  subscription_status text,
  period_end timestamptz,
  cancel_at_end boolean not null default false
);
alter table public.crew_billing_accounts enable row level security;
grant select on public.crew_billing_accounts to authenticated;
create policy billing_read_own on public.crew_billing_accounts for select to authenticated using ((select auth.uid()) = user_id);

create table public.crew_payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  kind text not null check (kind in ('subscription','deposit')),
  amount integer not null,
  currency text not null default 'jpy' check (currency = 'jpy'),
  status text not null check (status in ('pending','paid','failed','expired','refunded')),
  refunded_amount integer not null default 0 check (refunded_amount >= 0 and refunded_amount <= amount),
  refund_status text,
  created_at timestamptz not null default now(),
  constraint fixed_plan_amount check ((kind='subscription' and amount=2980) or (kind='deposit' and amount=10000))
);
create index crew_orders_user_date_idx on public.crew_payment_orders(user_id, created_at desc);
alter table public.crew_payment_orders enable row level security;
grant select on public.crew_payment_orders to authenticated;
create policy orders_read_own on public.crew_payment_orders for select to authenticated using ((select auth.uid()) = user_id);

-- No financial writes or private profiles are available to unauthenticated users.
revoke all on public.crew_profiles, public.crew_saved_profiles, public.crew_billing_accounts, public.crew_payment_orders from anon;
revoke insert, update, delete on public.crew_directory, public.crew_billing_accounts, public.crew_payment_orders from authenticated;
grant all on public.crew_directory, public.crew_profiles, public.crew_saved_profiles, public.crew_billing_accounts, public.crew_payment_orders to service_role;
