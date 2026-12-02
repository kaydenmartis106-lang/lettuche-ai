-- Run this in your Supabase project's SQL Editor.
create table if not exists public.chats (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.chats enable row level security;

create policy "Users can read their own chats"
on public.chats for select to authenticated
using (auth.uid() = user_id);

create policy "Users can create their own chats"
on public.chats for insert to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own chats"
on public.chats for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete their own chats"
on public.chats for delete to authenticated
using (auth.uid() = user_id);

create index if not exists chats_user_updated_idx
on public.chats (user_id, updated_at desc);