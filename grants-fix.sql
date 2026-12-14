-- 修复「拉取云端进度失败 permission denied for table progress」
-- 在 Supabase Dashboard -> SQL Editor 粘贴运行一次即可。
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
notify pgrst, 'reload schema';
