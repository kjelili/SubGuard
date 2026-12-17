-- SubGuard initial schema: organisations, projects, events, applications, notices, audit log.
-- Every table is protected by row-level security scoped to organisation membership.


-- ---------------------------------------------------------------- organisations & membership

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);

-- Security definer avoids recursive RLS on memberships.
create or replace function public.is_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = target_org and m.user_id = auth.uid()
  );
$$;

create or replace function public.create_organisation(org_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.memberships where user_id = auth.uid()) then
    raise exception 'This account already belongs to an organisation';
  end if;
  insert into public.organisations(name) values (org_name) returning id into new_id;
  insert into public.memberships(org_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;
revoke all on function public.create_organisation(text) from public;
grant execute on function public.create_organisation(text) to authenticated;

-- ---------------------------------------------------------------- domain tables

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 200),
  counterparty text not null default '',
  contract_ref text not null default '',
  contract_form text not null check (contract_form in ('nec4_ecs', 'jct_dbsub_2016', 'scheme')),
  overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(overrides) = 'object'),
  rules_confirmed boolean not null default false,
  archived boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_org_idx on public.projects(org_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 300),
  description text not null default '',
  kind text not null check (kind in ('instruction_from_contractor', 'physical_conditions', 'access_or_information_delay', 'other')),
  aware_date date not null,
  instructed_by text not null default '',
  est_cost numeric(14,2) check (est_cost is null or est_cost >= 0),
  est_days integer check (est_days is null or est_days >= 0),
  status text not null default 'open' check (status in ('open', 'notified', 'quoted', 'accepted', 'rejected', 'implemented', 'withdrawn')),
  notified_date date,
  reply_received_date date,
  failure_notice_date date,
  quotation_instructed_date date,
  quotation_submitted_date date,
  agreed_value numeric(14,2),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (notified_date is null or notified_date >= aware_date),
  check (reply_received_date is null or (notified_date is not null and reply_received_date >= notified_date)),
  check (failure_notice_date is null or (notified_date is not null and failure_notice_date >= notified_date))
);
create index events_project_idx on public.events(project_id);
create index events_org_idx on public.events(org_id);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  reference text not null default '',
  valuation_date date not null,
  submitted_date date not null,
  amount_applied numeric(14,2) not null check (amount_applied >= 0),
  payment_notice_date date,
  payment_notice_amount numeric(14,2),
  pay_less_date date,
  pay_less_amount numeric(14,2),
  default_notice_date date,
  paid_date date,
  paid_amount numeric(14,2) check (paid_amount is null or paid_amount >= 0),
  suspension_notice_date date,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index applications_project_idx on public.applications(project_id);
create index applications_org_idx on public.applications(org_id);

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organisations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  source_type text not null check (source_type in ('event', 'application')),
  source_id uuid not null,
  notice_type text not null check (notice_type in ('nec_ce_notification', 'nec_failure_to_reply', 'instruction_confirmation', 'default_payment_notice', 'suspension_notice')),
  body text not null,
  sent_date date,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notices_project_idx on public.notices(project_id);

-- A child row must belong to the same organisation as its project.
create or replace function public.enforce_project_org()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.projects p where p.id = new.project_id and p.org_id = new.org_id) then
    raise exception 'Project does not belong to this organisation';
  end if;
  return new;
end;
$$;

create trigger events_project_org before insert or update on public.events
  for each row execute function public.enforce_project_org();
create trigger applications_project_org before insert or update on public.applications
  for each row execute function public.enforce_project_org();
create trigger notices_project_org before insert or update on public.notices
  for each row execute function public.enforce_project_org();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_touch before update on public.projects for each row execute function public.touch_updated_at();
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
create trigger applications_touch before update on public.applications for each row execute function public.touch_updated_at();
create trigger notices_touch before update on public.notices for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- audit log (append-only)

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id uuid not null,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index audit_org_idx on public.audit_log(org_id, at desc);

create or replace function public.write_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_log(org_id, actor, action, entity, entity_id, before, after)
  values (
    coalesce(new.org_id, old.org_id),
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new.id, old.id),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger projects_audit after insert or update or delete on public.projects for each row execute function public.write_audit();
create trigger events_audit after insert or update or delete on public.events for each row execute function public.write_audit();
create trigger applications_audit after insert or update or delete on public.applications for each row execute function public.write_audit();
create trigger notices_audit after insert or update or delete on public.notices for each row execute function public.write_audit();

-- ---------------------------------------------------------------- row-level security

alter table public.organisations enable row level security;
alter table public.memberships enable row level security;
alter table public.projects enable row level security;
alter table public.events enable row level security;
alter table public.applications enable row level security;
alter table public.notices enable row level security;
alter table public.audit_log enable row level security;

create policy org_read on public.organisations for select to authenticated using (public.is_member(id));
create policy org_update on public.organisations for update to authenticated
  using (exists (select 1 from public.memberships m where m.org_id = organisations.id and m.user_id = auth.uid() and m.role in ('owner', 'admin')));

create policy membership_read on public.memberships for select to authenticated using (public.is_member(org_id));

do $$
declare t text;
begin
  foreach t in array array['projects', 'events', 'applications', 'notices'] loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.is_member(org_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.is_member(org_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.is_member(org_id)) with check (public.is_member(org_id))', t);
  end loop;
end $$;

-- Deletes are not allowed from the app: archive projects, withdraw events. Keeps the evidence trail intact.

create policy audit_read on public.audit_log for select to authenticated using (public.is_member(org_id));
-- No insert/update/delete policies on audit_log: only the security-definer trigger writes to it.
