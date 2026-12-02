-- Automatic CBE & Telebirr Payment Verification System
-- Integrates with existing public.profiles & auth.users without duplicating subscription or auth tables.

create table if not exists public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id text not null,
  plan_name text not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  provider text not null check (provider in ('cbe', 'telebirr')),
  expected_amount numeric(12, 2) not null check (expected_amount > 0),
  currency text not null default 'ETB',
  status text not null default 'PENDING' check (status in ('PENDING', 'PROCESSING', 'VERIFIED', 'REJECTED', 'INCONCLUSIVE')),
  expires_at timestamptz not null,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_intents_user_created_idx
  on public.payment_intents (user_id, created_at desc);

create index if not exists payment_intents_status_idx
  on public.payment_intents (status, created_at desc);

alter table public.payment_intents enable row level security;

create policy "Users can view their own payment intents"
  on public.payment_intents for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Users cannot directly update verification status or activate subscriptions.

create table if not exists public.payment_verifications (
  id uuid primary key default gen_random_uuid(),
  payment_intent_id uuid not null references public.payment_intents (id) on delete cascade,
  screenshot_path text not null,
  file_mime_type text not null,
  file_size_bytes integer not null check (file_size_bytes > 0),
  detected_provider text check (detected_provider in ('cbe', 'telebirr')),
  receipt_format text not null default 'image' check (receipt_format in ('image', 'pdf', 'html')),
  qr_url text,
  transaction_id text,
  sender_name text,
  receiver_name text,
  detected_amount numeric(12, 2),
  transaction_date text,
  verification_status text not null check (verification_status in ('PENDING', 'PROCESSING', 'VERIFIED', 'REJECTED', 'INCONCLUSIVE')),
  verification_message text not null default '',
  mismatches jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists payment_verifications_intent_created_idx
  on public.payment_verifications (payment_intent_id, created_at desc);

alter table public.payment_verifications enable row level security;

create policy "Users can view their own payment verifications"
  on public.payment_verifications for select
  to authenticated
  using (
    exists (
      select 1 from public.payment_intents pi
      where pi.id = payment_verifications.payment_intent_id
        and pi.user_id = (select auth.uid())
    )
  );

create table if not exists public.used_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('cbe', 'telebirr')),
  transaction_id text not null,
  normalized_transaction_id text not null,
  payment_intent_id uuid not null references public.payment_intents (id) on delete restrict,
  created_at timestamptz not null default now()
);

create unique index if not exists used_payment_transactions_provider_txn_uidx
  on public.used_payment_transactions (provider, normalized_transaction_id);

alter table public.used_payment_transactions enable row level security;
-- No direct client policies on used_payment_transactions; service-role only.

create table if not exists public.payment_audit_logs (
  id uuid primary key default gen_random_uuid(),
  payment_intent_id uuid references public.payment_intents (id) on delete set null,
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_role text not null check (actor_role in ('user', 'system', 'admin')),
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists payment_audit_logs_intent_idx
  on public.payment_audit_logs (payment_intent_id, created_at desc);

alter table public.payment_audit_logs enable row level security;
-- No direct client policies on payment_audit_logs; service-role / admin only.

-- Private Supabase Storage bucket for uploaded payment screenshots & PDFs
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-receipts',
  'payment-receipts',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do nothing;

create policy "Authenticated users upload receipts into their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'payment-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Authenticated users read their own uploaded receipts"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'payment-receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Atomic subscription activation + transaction lock (extends existing unexpired plan)
create or replace function public.activate_verified_payment(
  p_payment_intent_id uuid,
  p_transaction_id text,
  p_duration_days integer,
  p_actor_role text default 'system',
  p_actor_user_id uuid default null
)
returns table (
  activated boolean,
  already_activated boolean,
  plan text,
  billing_cycle text,
  plan_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_intent public.payment_intents%rowtype;
  v_profile public.profiles%rowtype;
  v_norm_txn text;
  v_base_time timestamptz;
  v_new_expiry timestamptz;
begin
  select * into v_intent
  from public.payment_intents
  where id = p_payment_intent_id
  for update;

  if not found then
    raise exception 'payment_intent_not_found';
  end if;

  if v_intent.status <> 'VERIFIED' then
    raise exception 'payment_intent_not_verified';
  end if;

  if v_intent.activated_at is not null then
    select * into v_profile from public.profiles where id = v_intent.user_id;
    return query select true, true, v_profile.plan, v_profile.billing_cycle, v_profile.plan_expires_at;
    return;
  end if;

  v_norm_txn := upper(regexp_replace(coalesce(p_transaction_id, ''), '[^A-Za-z0-9]', '', 'g'));
  if v_norm_txn = '' then
    raise exception 'missing_transaction_id';
  end if;

  insert into public.used_payment_transactions (provider, transaction_id, normalized_transaction_id, payment_intent_id)
  values (v_intent.provider, p_transaction_id, v_norm_txn, v_intent.id);

  select * into v_profile
  from public.profiles
  where id = v_intent.user_id
  for update;

  v_base_time := greatest(coalesce(v_profile.plan_expires_at, now()), now());
  v_new_expiry := v_base_time + make_interval(days => greatest(1, p_duration_days));

  update public.profiles
  set
    plan = v_intent.plan_name,
    billing_cycle = v_intent.billing_cycle,
    plan_expires_at = v_new_expiry
  where id = v_intent.user_id;

  update public.payment_intents
  set
    activated_at = now(),
    updated_at = now()
  where id = v_intent.id;

  insert into public.payment_audit_logs (payment_intent_id, actor_user_id, actor_role, action, detail)
  values (
    v_intent.id,
    p_actor_user_id,
    p_actor_role,
    'subscription_activated',
    jsonb_build_object(
      'plan', v_intent.plan_name,
      'billing_cycle', v_intent.billing_cycle,
      'expires_at', v_new_expiry,
      'normalized_transaction_id', v_norm_txn
    )
  );

  return query select true, false, v_intent.plan_name, v_intent.billing_cycle, v_new_expiry;
end;
$$;
