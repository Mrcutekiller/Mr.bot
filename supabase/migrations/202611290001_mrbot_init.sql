-- Mr.bot initial Supabase schema (profiles, CBE Birr & Telebirr payments, and feedback)

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  plan text not null default 'starter',
  billing_cycle text check (billing_cycle in ('monthly', 'yearly')),
  plan_expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  plan text not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  amount_etb integer not null check (amount_etb >= 0),
  tin text not null,
  provider text not null default 'cbe_birr' check (provider in ('cbe_birr', 'telebirr')),
  approved boolean not null default false,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists payments_user_created_idx
  on public.payments (user_id, created_at desc);

create unique index if not exists payments_approved_tin_uidx
  on public.payments (lower(tin))
  where approved = true and tin <> '';

alter table public.payments enable row level security;

create policy "Users can view their own payment bills"
  on public.payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Anonymous',
  rating smallint not null check (rating between 1 and 5),
  message text not null check (char_length(message) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists feedback_created_idx
  on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "Anyone can read public feedback"
  on public.feedback for select
  to anon, authenticated
  using (true);

create policy "Anyone can submit feedback"
  on public.feedback for insert
  to anon, authenticated
  with check (rating between 1 and 5 and char_length(message) between 1 and 1000);
