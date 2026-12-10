-- Split Rock Trip Planner: shared database
-- Run this once in the Supabase SQL editor (Project > SQL Editor > New query).

create table if not exists public.trip_items (
  trip_id    text        not null,
  kind       text        not null,   -- e.g. person, meal, gear, receipt, note, rapid, campsite, photo
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text,
  deleted    boolean     not null default false,
  primary key (trip_id, kind, id)
);

create index if not exists trip_items_trip on public.trip_items (trip_id);

-- Live updates for everyone viewing a trip
alter publication supabase_realtime add table public.trip_items;
alter table public.trip_items replica identity full;

-- Access: v1 uses "anyone with the trip link can edit" (the trip id is a long random code).
-- Tighten this with Supabase Auth (e.g. email magic links for the roster) before wider release.
alter table public.trip_items enable row level security;
drop policy if exists "link holders can read" on public.trip_items;
drop policy if exists "link holders can write" on public.trip_items;
drop policy if exists "link holders can update" on public.trip_items;
create policy "link holders can read"   on public.trip_items for select using (true);
create policy "link holders can write"  on public.trip_items for insert with check (true);
create policy "link holders can update" on public.trip_items for update using (true);

-- Central photo storage (campsite thunderbox / fire pit / site photos, receipts, trip report)
insert into storage.buckets (id, name, public)
values ('trip-photos', 'trip-photos', true)
on conflict (id) do nothing;

drop policy if exists "anyone can upload trip photos" on storage.objects;
create policy "anyone can upload trip photos" on storage.objects
  for insert with check (bucket_id = 'trip-photos');

-- Never let a late (offline-queued) upload overwrite a newer edit from someone else.
create or replace function public.trip_items_keep_newest() returns trigger
language plpgsql as $$
begin
  if old.updated_at > new.updated_at then
    return old;
  end if;
  return new;
end $$;

drop trigger if exists trip_items_keep_newest on public.trip_items;
create trigger trip_items_keep_newest before update on public.trip_items
  for each row execute function public.trip_items_keep_newest();
