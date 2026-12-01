-- ============================================================================
-- HARDENING ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
-- Jalankan script ini di Supabase SQL Editor untuk memperketat keamanan akses:
-- 1. Membatasi akses SELECT tabel `users` agar tidak terbuka ke publik/anon.
-- 2. Membatasi hak tulis `coach` pada `enrollments`, `sessions`, `attendances`,
--    dan `grades` hanya untuk ekstrakurikuler yang dibinanya (bukan semua ekskul).
-- 3. Mencegah pemalsuan `user_id` saat insert ke `audit_logs`.
-- ============================================================================

-- 1. Helper: cek apakah user saat ini adalah pembina (1, 2, atau 3) dari ekskul tertentu
CREATE OR REPLACE FUNCTION public.is_coach_of(p_extracurricular_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.extracurriculars e
    WHERE e.id = p_extracurricular_id
      AND (
        e.coach_id = auth.uid()
        OR e.coach_id_2 = auth.uid()
        OR e.coach_id_3 = auth.uid()
      )
  );
$$;

-- Helper: ambil student_id milik user saat ini tanpa memicu rekursi RLS pada `public.users`
CREATE OR REPLACE FUNCTION public.get_my_student_id()
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT student_id FROM public.users WHERE id = auth.uid();
$$;

-- 2. Perketat SELECT pada `public.users` (hapus `USING (true)` yang terbuka untuk anon)
-- Catatan: JANGAN melakukan subquery ke tabel lain (mis. `enrollments`) di policy `users`
-- agar tidak terjadi infinite recursion RLS.
DROP POLICY IF EXISTS "Semua user bisa melihat user lain (opsional, disesuaikan)" ON public.users;
DROP POLICY IF EXISTS "Authenticated users read own or coach profiles" ON public.users;
CREATE POLICY "Authenticated users read own or coach profiles"
ON public.users
FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR public.get_user_role() IN ('admin', 'coach')
  OR role = 'coach'
);

-- 3. Perketat `enrollments`
DROP POLICY IF EXISTS "Semua bisa melihat enrollment" ON public.enrollments;
DROP POLICY IF EXISTS "Admin dan Coach bisa ubah enrollment" ON public.enrollments;
DROP POLICY IF EXISTS "Authenticated read relevant enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Admin manage all enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Coach manage assigned enrollments" ON public.enrollments;

CREATE POLICY "Authenticated read relevant enrollments"
ON public.enrollments
FOR SELECT
TO authenticated
USING (
  public.get_user_role() = 'admin'
  OR public.is_coach_of(extracurricular_id)
  OR student_id = public.get_my_student_id()
);

CREATE POLICY "Admin manage all enrollments"
ON public.enrollments
FOR ALL
TO authenticated
USING (public.get_user_role() = 'admin')
WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY "Coach manage assigned enrollments"
ON public.enrollments
FOR ALL
TO authenticated
USING (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
)
WITH CHECK (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
);

-- 4. Perketat `sessions`
DROP POLICY IF EXISTS "Semua bisa melihat session" ON public.sessions;
DROP POLICY IF EXISTS "Admin dan Coach bisa ubah session" ON public.sessions;
DROP POLICY IF EXISTS "Authenticated read sessions" ON public.sessions;
DROP POLICY IF EXISTS "Admin manage all sessions" ON public.sessions;
DROP POLICY IF EXISTS "Coach manage assigned sessions" ON public.sessions;

CREATE POLICY "Authenticated read sessions"
ON public.sessions
FOR SELECT
TO authenticated
USING (true);

CREATE POLICY "Admin manage all sessions"
ON public.sessions
FOR ALL
TO authenticated
USING (public.get_user_role() = 'admin')
WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY "Coach manage assigned sessions"
ON public.sessions
FOR ALL
TO authenticated
USING (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
)
WITH CHECK (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
);

-- 5. Perketat `attendances` (coach hanya untuk sesi ekskul binaannya)
DROP POLICY IF EXISTS "Admin, Coach baca absensi" ON public.attendances;
DROP POLICY IF EXISTS "Admin, Coach ubah absensi" ON public.attendances;
DROP POLICY IF EXISTS "Admin manage all attendances" ON public.attendances;
DROP POLICY IF EXISTS "Coach manage assigned attendances" ON public.attendances;

CREATE POLICY "Admin manage all attendances"
ON public.attendances
FOR ALL
TO authenticated
USING (public.get_user_role() = 'admin')
WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY "Coach manage assigned attendances"
ON public.attendances
FOR ALL
TO authenticated
USING (
  public.get_user_role() = 'coach'
  AND EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id = attendances.session_id
      AND public.is_coach_of(s.extracurricular_id)
  )
)
WITH CHECK (
  public.get_user_role() = 'coach'
  AND EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id = attendances.session_id
      AND public.is_coach_of(s.extracurricular_id)
  )
);

-- 6. Perketat `grades` (coach hanya untuk ekskul binaannya)
DROP POLICY IF EXISTS "Admin, Coach baca nilai" ON public.grades;
DROP POLICY IF EXISTS "Admin, Coach ubah nilai" ON public.grades;
DROP POLICY IF EXISTS "Admin manage all grades" ON public.grades;
DROP POLICY IF EXISTS "Coach manage assigned grades" ON public.grades;

CREATE POLICY "Admin manage all grades"
ON public.grades
FOR ALL
TO authenticated
USING (public.get_user_role() = 'admin')
WITH CHECK (public.get_user_role() = 'admin');

CREATE POLICY "Coach manage assigned grades"
ON public.grades
FOR ALL
TO authenticated
USING (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
)
WITH CHECK (
  public.get_user_role() = 'coach'
  AND public.is_coach_of(extracurricular_id)
);

-- 7. Perketat `audit_logs` agar user tidak bisa memalsukan `user_id` milik orang lain
DROP POLICY IF EXISTS "Semua user terotentikasi bisa memasukkan log audit" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated insert own audit log" ON public.audit_logs;
CREATE POLICY "Authenticated insert own audit log"
ON public.audit_logs
FOR INSERT
TO authenticated
WITH CHECK (user_id IS NULL OR user_id = auth.uid());

