# Desain: Tracking Pelatih Belum Memberikan Penilaian Siswa & Rekap WhatsApp

**Tanggal:** 2026-12-01  
**Lokasi UI:** Halaman Admin → Laporan & Rekap (`src/pages/admin/RecapManagement.jsx`) → Tab `Laporan Nilai Siswa` (`grades`)

---

## 1. Latar Belakang & Tujuan

Admin membutuhkan cara cepat untuk memantau pelatih/ekstrakurikuler mana saja yang belum menginput atau belum melengkapi penilaian siswa (`grades`) pada periode semester dan tahun ajaran berjalan, serta menyalin rekapnya dalam format siap kirim ke WhatsApp (baik rekap seluruh pelatih/ekskul untuk grup maupun pengingat per ekskul).

---

## 2. Arsitektur & Unit Kode

Mengikuti prinsip pemisahan logika murni agar mudah diuji dan tidak membebani `RecapManagement.jsx`:

1. **`src/utils/gradeTrackingHelper.js`** (Baru)
   - `buildGradeTrackingRows({ extracurriculars, enrollments, grades, targetSemester, targetAcademicYear, filters })`
     - Menghitung daftar baris tracking per ekstrakurikuler aktif (yang memiliki minimal 1 siswa terdaftar sesuai filter).
     - Mengembalikan `{ rows, stats }`.
   - `formatAllGradeTrackingWhatsApp({ rows, targetSemester, targetAcademicYear })`
     - Menghasilkan teks laporan WhatsApp untuk seluruh ekskul yang berstatus belum lengkap (`not_started` atau `partial`). Mengembalikan `null` jika semua sudah lengkap.
   - `formatSingleGradeTrackingWhatsApp({ row, targetSemester, targetAcademicYear })`
     - Menghasilkan teks pesan pengingat WhatsApp personal untuk satu ekskul/pelatih.

2. **`tests/gradeTrackingHelper.test.js`** (Baru)
   - Unit test Vitest untuk seluruh kasus: ekskul tanpa penilaian (`not_started`), sebagian (`partial`), lengkap (`completed`), multi-pelatih (`coach`, `coach2`, `coach3`), record `grades` dengan semua skor `null` (dianggap belum dinilai), filter (`selectedEkskul`, `selectedCoach`, `selectedClass`, `searchQuery`), pengurutan, dan format pesan WhatsApp (semua & tunggal).

3. **`src/pages/admin/RecapManagement.jsx`** (Modifikasi)
   - Menambahkan state `gradeViewMode` (`'grades' | 'tracking'`, default `'grades'`).
   - Menambahkan sub-tab toggle di dalam `activeTab === 'grades'`:
     - **Data Nilai** (`gradeReportRows.length`)
     - **Tracking Pelatih** (`gradeTrackingStats.incompleteCount`)
   - Menampilkan metrik ringkas, banner tombol `Salin Laporan WA (Semua)`, tabel tracking per ekskul/pelatih dengan tombol `Salin Pengingat`, serta menyesuaikan `exportGradesToExcel` / toolbar count saat `gradeViewMode === 'tracking'`.

---

## 3. Aturan Bisnis & Perhitungan

### 3.1 Periode Target
- `targetGradeSemester`: `selectedSemester || getDefaultGradeSemester()` (contoh: `'Akhir Semester Ganjil'`).
- `targetGradeAcademicYear`: `selectedAcademicYear || getDefaultAcademicYear()` (contoh: `'2026/2027'`).

### 3.2 Definisi "Sudah Dinilai"
Sebuah record pada tabel `grades` dihitung sebagai penilaian yang sudah diberikan apabila:
- `grade.semester === targetSemester` dan `grade.academic_year === targetAcademicYear`
- Minimal satu dari `attitude_score`, `skill_score`, atau `activity_score` bernilai tidak `null`, tidak `undefined`, dan tidak `''` (nilai `0` tetap dihitung sah).
- Dikelompokkan berdasarkan pasangan unik `${student_id}::${extracurricular_id}`.

### 3.3 Pengelompokan & Filter per Ekskul
Untuk setiap `extracurricular` yang ada:
- Ambil daftar `enrollments` milik ekskul tersebut (yang memiliki `student_id`).
- Terapkan filter `selectedEkskul`, `selectedCoach` (cocok dengan `coach_id`, `coach_id_2`, atau `coach_id_3`), dan `selectedClass` (memakai `matchesClass(enr.student?.class, selectedClass)`).
- Ekskul tanpa siswa terdaftar yang lolos filter (`totalStudents === 0`) tidak ditampilkan di tabel tracking agar tidak memunculkan baris kosong/palsu.
- Terapkan `searchQuery` (case-insensitive) pada nama ekskul atau nama gabungan pelatih.
- Susun `coachName` dari `[ekskul.coach?.full_name, ekskul.coach2?.full_name, ekskul.coach3?.full_name].filter(Boolean).join(', ') || '-'`.

### 3.4 Status & Pengurutan
- `gradedCount`: jumlah siswa terdaftar pada ekskul tersebut yang memiliki penilaian sah pada periode target.
- `pendingCount`: `totalStudents - gradedCount`.
- `percentage`: `Math.round((gradedCount / totalStudents) * 100)`.
- `status`:
  - `'not_started'` jika `gradedCount === 0`
  - `'partial'` jika `gradedCount > 0 && gradedCount < totalStudents`
  - `'completed'` jika `gradedCount === totalStudents`
- Urutan default: `'not_started'` paling atas, diikuti `'partial'`, lalu `'completed'`. Dalam status yang sama, urutkan berdasarkan `pendingCount` terbesar lalu nama ekskul alfabetis.

### 3.5 Statistik Ringkas (`stats`)
Dihitung dari baris hasil filter (sebelum/sesuai filter aktif):
- `total`: total ekskul aktif
- `completed`: jumlah ekskul berstatus `'completed'`
- `partial`: jumlah ekskul berstatus `'partial'`
- `notStarted`: jumlah ekskul berstatus `'not_started'`
- `incompleteCount`: `partial + notStarted`

---

## 4. Desain UI & Interaksi

1. **Sub-tab & Indikator Periode**
   - Di bagian atas tab `Laporan Nilai Siswa`:
     - Tombol `Data Nilai (<jumlah>)`
     - Tombol `Tracking Pelatih (<incompleteCount>)`
     - Label kanan: `Periode Tracking: <targetGradeSemester> (<targetGradeAcademicYear>)`
2. **4 Kartu Metrik** (saat `gradeViewMode === 'tracking'`):
   - Total Ekskul Aktif
   - Lengkap (hijau)
   - Sebagian (oranye)
   - Belum Menilai (merah)
3. **Banner Aksi WhatsApp**:
   - Judul: `Rekap Penilaian Siswa oleh Pelatih`
   - Deskripsi singkat + tombol `Salin Laporan WA (Semua)` (memanggil `navigator.clipboard.writeText`, memutar `soundManager.playCoin()`, dan menampilkan `toast.success`). Jika semua lengkap, menampilkan `toast.info`.
4. **Tabel Tracking**:
   - Kolom: `No`, `Ekstrakurikuler`, `Pelatih`, `Siswa Terdaftar`, `Sudah Dinilai` (`X / Y (Z%)`), `Belum Dinilai`, `Status` (badge), `Aksi` (`Salin Pengingat` jika `status !== 'completed'`, atau teks `Lengkap` jika sudah selesai).
5. **Export Excel & Toolbar**:
   - Saat `gradeViewMode === 'tracking'`, jumlah data di toolbar dan tombol `Export Excel` mengekspor daftar tracking penilaian (`rekap_tracking_penilaian_siswa.xlsx`).

---

## 5. Format Pesan WhatsApp

### 5.1 Rekap Semua (`formatAllGradeTrackingWhatsApp`)
```text
*🚨 [LAPORAN PENILAIAN SISWA EKSKUL] 🚨*
Periode: Akhir Semester Ganjil (2026/2027)

Berikut daftar ekstrakurikuler/pelatih yang belum melengkapi penilaian siswa:

1. *Basket* (Pelatih: Budi Santoso)
   - Status: Belum menilai sama sekali (0/20 siswa)
2. *Pramuka* (Pelatih: Andi Wijaya, Siti Aminah)
   - Status: Sebagian (12/20 siswa dinilai, kurang 8 siswa)

Mohon para pelatih terkait segera melengkapi penilaian siswa di aplikasi. Terima kasih.
```

### 5.2 Pengingat Tunggal (`formatSingleGradeTrackingWhatsApp`)
```text
*Halo Budi Santoso,*

Mohon segera melengkapi penilaian siswa untuk ekstrakurikuler *Basket* pada periode *Akhir Semester Ganjil (2026/2027)*:
- Progres saat ini: 0 dari 20 siswa dinilai (kurang 20 siswa).

Silakan input nilai melalui portal pelatih. Terima kasih!
```
