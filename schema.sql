-- J1 面试模拟：Supabase 建表 SQL
-- 用法：Supabase Dashboard -> SQL Editor -> 粘贴整份 -> Run。可重复执行。
-- 前提：Authentication -> Providers -> Phone 已启用（测试号或正式短信，见 README-配置说明.md）。

create extension if not exists pgcrypto;

-- 用户资料（手机号本身存在 auth.users，这里不重复存完整号码）
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 云端进度：一人一行。done/scores 与前端 localStorage 结构一致，便于合并。
-- done   例：{"A1":true,"B3":true}
-- scores 例：{"A1":{"best":86,"tries":3},"A1:fu":{"best":70,"tries":1}}
create table if not exists public.progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  done jsonb not null default '{}'::jsonb,
  scores jsonb not null default '{}'::jsonb,
  voice_mode text check (voice_mode in ('mix','f','m')),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;

-- 表级授权（缺了会报 42501 permission denied，RLS 策略也救不了）
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.progress to authenticated;

-- RLS：登录用户只能读写自己的行；anon 无任何权限。
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "progress_select_own" on public.progress;
create policy "progress_select_own" on public.progress
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "progress_insert_own" on public.progress;
create policy "progress_insert_own" on public.progress
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "progress_update_own" on public.progress;
create policy "progress_update_own" on public.progress
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "progress_delete_own" on public.progress;
create policy "progress_delete_own" on public.progress
  for delete to authenticated using (auth.uid() = user_id);

-- 新用户注册时自动建 profiles + progress 空行
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  insert into public.progress (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- updated_at 自动刷新
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists progress_touch on public.progress;
create trigger progress_touch before update on public.progress
  for each row execute function public.touch_updated_at();
