-- =============================================================================
-- SCHEMA KHỞI TẠO SUPABASE CHO DỰ ÁN LỚP HỌC SỐ (lophocso)
-- Chạy toàn bộ file này trong Supabase Dashboard -> SQL Editor
-- =============================================================================

-- Bật extension UUID nếu chưa có
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. HỒ SƠ GIÁO VIÊN & GÓI CƯỚC (profiles)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  school_name text,
  role text not null default 'teacher' check (role in ('teacher', 'admin')),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_expires_at timestamptz,
  ai_credits int not null default 5,          -- Mặc định tặng 5 lượt AI miễn phí
  export_credits int not null default 3,      -- Hoặc đếm lượt xuất đề sạch
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own basic profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Trigger tự động tạo profile khi giáo viên đăng ký / đăng nhập lần đầu
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 2. LỚP HỌC & HỌC SINH (classes, students)
-- -----------------------------------------------------------------------------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,                         -- VD: "8A1", "Toán 9NC"
  grade text,                                 -- VD: "Lớp 8", "Tiểu học - Lớp 4"
  school_year text default '2025-2026',
  created_at timestamptz not null default now()
);

alter table public.classes enable row level security;

create policy "Users manage own classes"
  on public.classes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_no int not null default 1,            -- Số thứ tự trong lớp
  full_name text not null,
  team_name text default 'Tổ 1',              -- Tổ 1, Tổ 2, Tổ 3, Tổ 4
  parent_share_code text unique default encode(gen_random_bytes(6), 'hex'),
  total_stars int not null default 0,         -- Điểm thi đua tích lũy
  created_at timestamptz not null default now()
);

alter table public.students enable row level security;

create policy "Users manage own students"
  on public.students for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 3. ĐỀ THI, MA TRẬN & NGÂN HÀNG CÂU HỎI (exams, exam_questions)
-- -----------------------------------------------------------------------------
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,                        -- VD: "Kiểm tra Giữa kỳ I - Toán 8"
  subject text,                               -- Môn học
  grade text,                                 -- Khối lớp
  standard_type text not null default 'cv7991' check (standard_type in ('cv7991', 'tt27', 'custom')),
  duration_minutes int not null default 45,
  total_points numeric(4,2) not null default 10.00,
  matrix_json jsonb not null default '{}'::jsonb,  -- Lưu cấu hình Ma trận & Bản đặc tả
  share_code text unique default encode(gen_random_bytes(4), 'hex'), -- Mã giao thi online
  is_online_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.exams enable row level security;

create policy "Users manage own exams"
  on public.exams for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text,                                 -- Chủ đề / Bài học trong Ma trận
  question_type text not null check (
    question_type in ('multiple_choice', 'true_false_4', 'short_answer', 'essay')
  ),
  cognitive_level text not null default 'nhan_biet' check (
    cognitive_level in ('nhan_biet', 'thong_hieu', 'van_dung', 'van_dung_cao')
  ),
  points numeric(4,2) not null default 0.25,
  content text not null,                      -- Nội dung câu hỏi (hỗ trợ LaTeX)
  -- Với multiple_choice: {"options": ["A...", "B...", "C...", "D..."], "correctIndex": 0}
  -- Với true_false_4: {"statements": [{"text": "...", "isTrue": true}, ...]} (4 ý)
  -- Với short_answer: {"answer": "42", "acceptVariants": ["42.0"]}
  -- Với essay: {"rubric": "Hướng dẫn chấm..."}
  answer_data jsonb not null default '{}'::jsonb,
  explanation text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.exam_questions enable row level security;

create policy "Users manage own exam questions"
  on public.exam_questions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 4. PHÒNG GAME LIVE & BÀI THI ONLINE (game_sessions, student_submissions)
-- -----------------------------------------------------------------------------
create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pin_code text not null unique,              -- Mã PIN 6 số để HS vào phòng
  mode text not null default 'live_qr' check (mode in ('live_qr', 'tv_wheel', 'online_homework')),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  current_question_index int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.game_sessions enable row level security;

create policy "Users manage own game sessions"
  on public.game_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.student_submissions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  student_name text not null,
  class_name text,
  score numeric(5,2) not null default 0,
  answers_json jsonb not null default '{}'::jsonb,
  submitted_at timestamptz not null default now()
);

alter table public.student_submissions enable row level security;

-- Giáo viên chỉ xem được bài nộp thuộc session do mình tạo
create policy "Teachers view submissions of own sessions"
  on public.student_submissions for select
  using (
    exists (
      select 1 from public.game_sessions gs
      where gs.id = session_id and gs.user_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. THI ĐUA & NHẬN XÉT PHỤ HUYNH (behavior_logs)
-- -----------------------------------------------------------------------------
create table if not exists public.behavior_logs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  points int not null,                        -- +1, +2, -1...
  reason text not null,                       -- VD: "Phát biểu xây dựng bài", "Thiếu BTVN"
  created_at timestamptz not null default now()
);

alter table public.behavior_logs enable row level security;

create policy "Users manage own behavior logs"
  on public.behavior_logs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6. ĐƠN THANH TOÁN VIETQR & LỊCH SỬ AI (payment_orders, ai_usage_logs)
-- -----------------------------------------------------------------------------
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_code text not null unique,            -- VD: "LHS20261206001" (khớp nội dung CK)
  package_type text not null check (package_type in ('credits_20', 'pro_month', 'pro_semester', 'pro_year')),
  amount_vnd int not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.payment_orders enable row level security;

create policy "Users view own orders"
  on public.payment_orders for select
  using (auth.uid() = user_id);

create policy "Users create own pending orders"
  on public.payment_orders for insert
  with check (auth.uid() = user_id and status = 'pending');

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,                       -- 'generate_questions', 'variant_question', 'student_comment'
  tokens_used int default 0,
  created_at timestamptz not null default now()
);

alter table public.ai_usage_logs enable row level security;

create policy "Users view own AI logs"
  on public.ai_usage_logs for select
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 7. INDEX TỐI ƯU TRUY VẤN & HÀM TRỪ LƯỢT AI AN TOÀN (ATOMIC)
-- -----------------------------------------------------------------------------
create index if not exists idx_classes_user_id on public.classes(user_id);
create index if not exists idx_students_class_id on public.students(class_id);
create index if not exists idx_exam_questions_exam_id on public.exam_questions(exam_id);
create index if not exists idx_game_sessions_exam_id on public.game_sessions(exam_id);
create index if not exists idx_behavior_logs_student_id on public.behavior_logs(student_id);
create index if not exists idx_payment_orders_user_id on public.payment_orders(user_id);

-- Hàm trừ 1 lượt AI an toàn (tránh race condition khi bấm nhiều lần liên tiếp)
-- Chỉ gọi từ Server Route (SUPABASE_SERVICE_ROLE_KEY)
create or replace function public.use_ai_credit(
  p_user_id uuid,
  p_action text,
  p_tokens int default 0
)
returns boolean as $$
declare
  v_updated_id uuid;
begin
  update public.profiles
  set ai_credits = case when role = 'admin' then ai_credits else ai_credits - 1 end,
      updated_at = now()
  where id = p_user_id and (role = 'admin' or ai_credits > 0)
  returning id into v_updated_id;

  if v_updated_id is null then
    return false;
  end if;

  insert into public.ai_usage_logs (user_id, action, tokens_used)
  values (p_user_id, p_action, p_tokens);

  return true;
end;
$$ language plpgsql security definer;

