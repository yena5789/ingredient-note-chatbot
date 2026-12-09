-- ============================================================================
-- [제안] chat_logs 접근 정책 강화안 — 실행 전에 직접 검토하세요.
-- ============================================================================
-- 현재 supabase/schema.sql 은 anon key 로 전 테이블 읽기/쓰기를 허용합니다.
-- 학습용으로는 단순하지만, 공개된 anon key 를 가진 누구나 모든 세션의
-- 대화 로그를 읽을 수 있다는 뜻입니다(세션 ID는 추측 가능한 값이 아님에도
-- select 가 열려 있으면 전체 조회가 가능).
--
-- 아래는 "쓰기는 허용, 읽기는 자기 세션만" 을 목표로 하는 최소 변경안입니다.
-- 다만 anon key 만으로는 '자기 세션'을 서버가 검증할 수 없으므로
--   ① insert-only (읽기 차단, 이전 대화 불러오기는 포기)
--   ② Supabase Auth 로그인 도입 후 auth.uid() 기준 정책
-- 둘 중 하나를 골라야 합니다. ①은 바로 적용 가능하고, ②는 앱 수정이 필요합니다.
--
-- ⚠️ 이 파일은 실행되지 않았습니다. SQL Editor 에서 직접 검토 후 실행하세요.
-- ⚠️ 기존 데이터를 삭제하는 구문은 없습니다(정책만 교체).
-- ============================================================================


-- ---------------------------------------------------------------------------
-- 1단계: 현재 정책 제거 (정책 이름이 다르면 목록에서 확인)
-- ---------------------------------------------------------------------------
-- select * from pg_policies where tablename = 'chat_logs';
drop policy if exists "Allow anon full access" on chat_logs;


-- ---------------------------------------------------------------------------
-- 2단계-A: (바로 적용 가능) insert-only 정책
--   - 대화 저장은 되고, 브라우저에서 로그를 읽어 가지는 못합니다.
--   - 앱의 "이전 대화 불러오기" 버튼은 아무것도 돌려주지 않게 됩니다.
--     (실패해도 화면은 그대로 동작하도록 되어 있습니다)
-- ---------------------------------------------------------------------------
create policy "chat_logs insert only"
  on chat_logs
  for insert
  to anon
  with check (true);

-- 세션별 조회가 필요하다면 아래 주석을 풀지 말고 2단계-B 로 진행하세요.
-- (읽기를 열면 세션 ID 를 아는 사람이 그 대화를 읽을 수 있습니다)


-- ---------------------------------------------------------------------------
-- 2단계-B: (앱 수정 필요) 로그인 사용자 기준 정책
--   - Supabase Auth 로그인 후, user_id 컬럼으로 소유자를 구분합니다.
--   - 적용하려면 app/page.js 의 insert 에 user_id 를 넣고,
--     select 에 .eq("user_id", user.id) 조건을 추가해야 합니다.
-- ---------------------------------------------------------------------------
-- alter table chat_logs add column if not exists user_id uuid references auth.users (id);
-- create policy "chat_logs owner select"
--   on chat_logs for select to authenticated
--   using (auth.uid() = user_id);
-- create policy "chat_logs owner insert"
--   on chat_logs for insert to authenticated
--   with check (auth.uid() = user_id);


-- ---------------------------------------------------------------------------
-- 3단계: 조회 성능용 인덱스 (데이터 변경 없음)
-- ---------------------------------------------------------------------------
create index if not exists chat_logs_session_created_idx
  on chat_logs (session_id, created_at);


-- ============================================================================
-- 되돌리기: 학습용 열린 정책으로 돌아가려면
--   drop policy if exists "chat_logs insert only" on chat_logs;
--   create policy "Allow anon full access" on chat_logs
--     for all using (true) with check (true);
-- ============================================================================
