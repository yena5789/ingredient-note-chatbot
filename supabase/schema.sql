-- Supabase SQL Editor에서 실행하세요.

create table if not exists chat_logs (
  id uuid primary key default gen_random_uuid(),
  session_id text not null,
  role text not null,
  content text not null,
  created_at timestamptz default now()
);

alter table chat_logs enable row level security;

-- 학습용 프로젝트이므로 anon key로 자유롭게 읽고 쓸 수 있도록 허용합니다.
-- (실제 서비스로 확장할 때는 세션/유저별 권한 정책을 더 세밀하게 다시 설정하세요.)
create policy "Allow anon full access"
  on chat_logs
  for all
  using (true)
  with check (true);
