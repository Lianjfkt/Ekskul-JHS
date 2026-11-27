# Panduan Urutan Eksekusi Skrip SQL (Database Migrations)

File `.sql` di root repository tetap dipertahankan di tempatnya agar kompatibel dengan referensi lokal yang ada, namun sebaiknya dijalankan di Supabase SQL Editor secara berurutan sesuai kategori berikut saat melakukan setup environment baru:

## 1. Skema Awal (Core Schema)
1. `init_schema.sql` — Tabel inti (`users`, `students`, `extracurriculars`, `enrollments`, `sessions`, `attendances`, `grades`, RLS dasar).

## 2. Penambahan Fitur & Kolom
2. `add_mandatory_fields.sql` — Kolom ekskul wajib (`is_mandatory`, `mandatory_class`).
3. `add_announcements_and_logs.sql` — Tabel pengumuman dan audit log umum.
4. `create_notifications_table.sql` — Tabel notifikasi in-app.
5. `update_schema_dual_coach.sql` — Dukungan 2 pelatih per ekskul.
6. `update_schema_triple_coach.sql` — Dukungan 3 pelatih per ekskul.
7. `update_schema_multi_coach_sessions.sql` — Akses sesi untuk multi-pelatih.
8. `update_schema_session_target_class.sql` — Target kelas pada sesi latihan.
9. `update_schema_special_training.sql` — Latihan khusus & peserta khusus.
10. `update_schema_student_master_verification.sql` — Tabel master siswa & verifikasi pendaftaran.
11. `update_schema_student_registration.sql` — Alur registrasi siswa mandiri.
12. `update_schema_admin_student_crud.sql` — Kebijakan CRUD siswa untuk Admin.
13. `update_schema_admin_user_creation.sql` — RPC pembuatan user oleh Admin.
14. `update_schema_coach_evaluations_and_account_reset.sql` — Evaluasi pelatih & reset akun.
15. `update_schema_grades_history_and_audit.sql` — Riwayat nilai & `grade_audit_logs`.
16. `add_revert_columns_audit_logs.sql` — Kolom revert pada `grade_audit_logs`.
17. `update_schema_rpc_tracking.sql` — Fungsi RPC tracking.

## 3. Constraint, Perbaikan, & Optimasi
18. `add_unique_constraint_attendance.sql`
19. `add_unique_constraint_grades.sql`
20. `add_unique_constraint_sessions.sql`
21. `fix_attendance_submitted_flag.sql`
22. `fix_grades_missing_columns.sql`
23. `fix_tracking_sync_students.sql`
24. `update_schema_fixes.sql`
25. `optimize_database_performance.sql` — Index & optimasi query.

> **Tips:** Untuk pengembangan ke depan, pertimbangkan menginisialisasi Supabase CLI (`supabase init`) dan memindahkan migrasi baru ke `supabase/migrations/<timestamp>_<nama>.sql`.

