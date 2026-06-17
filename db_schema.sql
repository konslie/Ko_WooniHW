-- Supabase SQL Editor 에서 아래 쿼리를 복사하여 실행해주세요.

-- 1. 근무 시간 기록 테이블 생성
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.care_logs (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    date TEXT NOT NULL UNIQUE, -- 'yyyy-MM-dd' 형식, 유니크 제약조건 (하루에 하나의 근무/미근무만 기록)
    is_no_care BOOLEAN DEFAULT FALSE,
    start_time TEXT,  -- NULL 허용 (돌봄 없을 때)
    end_time TEXT,    -- NULL 허용
    memo TEXT,        -- 돌봄 없는 사유 등
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 2. RLS(Row Level Security) 활성화
-- Supabase 경고(rls_disabled_in_public)를 해소하고 익명 쓰기/삭제를 차단합니다.
ALTER TABLE public.care_logs ENABLE ROW LEVEL SECURITY;

-- 3. 정책 재생성
-- 비로그인 방문자는 달력 열람만 가능하고, 로그인한 사용자만 추가/수정/삭제할 수 있습니다.
DROP POLICY IF EXISTS "Allow public read care logs" ON public.care_logs;
DROP POLICY IF EXISTS "Allow authenticated insert care logs" ON public.care_logs;
DROP POLICY IF EXISTS "Allow authenticated update care logs" ON public.care_logs;
DROP POLICY IF EXISTS "Allow authenticated delete care logs" ON public.care_logs;

CREATE POLICY "Allow public read care logs"
ON public.care_logs
FOR SELECT
USING (true);

CREATE POLICY "Allow authenticated insert care logs"
ON public.care_logs
FOR INSERT
TO authenticated
WITH CHECK (true);

CREATE POLICY "Allow authenticated update care logs"
ON public.care_logs
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

CREATE POLICY "Allow authenticated delete care logs"
ON public.care_logs
FOR DELETE
TO authenticated
USING (true);
