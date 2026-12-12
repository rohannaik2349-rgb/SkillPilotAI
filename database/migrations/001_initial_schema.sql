-- ============================================================================
-- SkillPilotAI — 001_initial_schema.sql
-- Fresh PostgreSQL schema, Row Level Security (RLS), and Storage policies
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper trigger function to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  preferred_difficulty text not null default 'beginner'
    check (preferred_difficulty in ('beginner', 'intermediate', 'advanced')),
  preferred_theme text not null default 'dark'
    check (preferred_theme in ('dark', 'light')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. Encrypted Per-User API Keys
-- ----------------------------------------------------------------------------
create table if not exists public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('gemini', 'tavily', 'veo', 'elevenlabs')),
  encrypted_key text not null,
  iv text not null,
  auth_tag text not null,
  status text not null default 'connected'
    check (status in ('connected', 'invalid', 'quota_exceeded', 'error')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.user_api_keys enable row level security;

create policy "Users can manage own api keys"
  on public.user_api_keys for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create trigger user_api_keys_updated_at
  before update on public.user_api_keys
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Zara AI Conversations & Messages
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Conversation',
  subject text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.conversations enable row level security;

create policy "Users can manage own conversations"
  on public.conversations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create trigger conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  classification jsonb,
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

create policy "Users can manage own messages"
  on public.messages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at);

-- ----------------------------------------------------------------------------
-- 4. AI Learning Notes & Summaries
-- ----------------------------------------------------------------------------
create table if not exists public.learning_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null,
  content_markdown text not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.learning_notes enable row level security;

create policy "Users can manage own notes"
  on public.learning_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create trigger learning_notes_updated_at
  before update on public.learning_notes
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Dynamic Practice Sessions, Questions & Attempts
-- ----------------------------------------------------------------------------
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null,
  subject text not null,
  difficulty text not null default 'beginner'
    check (difficulty in ('beginner', 'intermediate', 'advanced')),
  total_questions integer not null default 0,
  correct_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.practice_sessions enable row level security;

create policy "Users can manage own practice sessions"
  on public.practice_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  question_type text not null,
  question_prompt text not null,
  user_answer text not null,
  is_correct boolean not null,
  score integer not null check (score >= 0 and score <= 100),
  feedback text not null,
  weak_area_tag text,
  created_at timestamptz not null default now()
);

alter table public.practice_attempts enable row level security;

create policy "Users can manage own practice attempts"
  on public.practice_attempts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6. Video Generation Jobs
-- ----------------------------------------------------------------------------
create table if not exists public.video_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text,
  prompt text not null,
  purpose text not null default 'educational',
  aspect_ratio text not null default '16:9' check (aspect_ratio in ('16:9', '9:16', '1:1')),
  requested_duration_seconds integer not null default 30,
  engine_path text not null default 'remotion_explainer'
    check (engine_path in ('native_veo', 'remotion_explainer')),
  status text not null default 'queued'
    check (status in ('queued', 'planning', 'processing', 'rendering', 'completed', 'failed', 'cancelled')),
  stage_label text not null default 'Queued',
  progress_percent integer check (progress_percent >= 0 and progress_percent <= 100),
  script jsonb,
  storage_path text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.video_jobs enable row level security;

create policy "Users can manage own video jobs"
  on public.video_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create unique index if not exists idx_video_jobs_idempotency
  on public.video_jobs (user_id, idempotency_key)
  where idempotency_key is not null;

create trigger video_jobs_updated_at
  before update on public.video_jobs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Flashcards, Study Planner & Career/Placement Tracker
-- ----------------------------------------------------------------------------
create table if not exists public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null,
  cards jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.flashcard_decks enable row level security;

create policy "Users can manage own flashcard decks"
  on public.flashcard_decks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  title text not null,
  target_date date,
  duration_minutes integer not null default 30,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.study_tasks enable row level security;

create policy "Users can manage own study tasks"
  on public.study_tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.placement_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_name text not null,
  role_title text not null,
  status text not null default 'planned'
    check (status in ('planned', 'applied', 'interviewing', 'offer', 'rejected')),
  deadline date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.placement_applications enable row level security;

create policy "Users can manage own placement applications"
  on public.placement_applications for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 8. Private Storage Buckets & Per-User Policies
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('user-uploads', 'user-uploads', false),
  ('generated-videos', 'generated-videos', false)
on conflict (id) do nothing;

create policy "Users can manage own uploads"
  on storage.objects for all
  using (
    bucket_id in ('user-uploads', 'generated-videos')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('user-uploads', 'generated-videos')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ----------------------------------------------------------------------------
-- 9. Role Grants (ensure authenticated role can access tables protected by RLS)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
