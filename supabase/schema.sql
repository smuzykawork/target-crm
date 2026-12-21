-- Виконай цей файл один раз: Supabase → SQL Editor → New query → встав → Run.
create table if not exists public.items (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  col        text not null,          -- sources | projects | tasks | fin | routines | settings
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id)
);

alter table public.items enable row level security;

-- кожен бачить і змінює тільки свої дані
drop policy if exists "own rows" on public.items;
create policy "own rows" on public.items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- синхронізація між телефоном і ПК в реальному часі
alter table public.items replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
