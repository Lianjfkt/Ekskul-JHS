# Tracking Pelatih Belum Memberikan Penilaian Siswa & Rekap WhatsApp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan tracking pelatih/ekstrakurikuler yang belum memberikan penilaian siswa (`grades`) di dalam tab `Laporan Nilai Siswa` pada `RecapManagement.jsx`, lengkap dengan fitur salin rekap WhatsApp (semua & pengingat per ekskul) dan ekspor Excel.

**Architecture:** Logika agregasi tracking penilaian per ekskul dan formatter pesan WhatsApp diisolasi ke modul fungsi murni `src/utils/gradeTrackingHelper.js` dengan unit test Node (`node:test`) di `tests/gradeTrackingHelper.test.js`. Komponen `src/pages/admin/RecapManagement.jsx` mengonsumsi helper tersebut melalui `useMemo` untuk menampilkan sub-tab `Data Nilai` dan `Tracking Pelatih` pada tab `grades`.

**Tech Stack:** React 18, Tailwind CSS, Lucide Icons, Node.js built-in test runner (`node --test`), ESLint (`npm run lint`), Vite (`npm run build`).

## Global Constraints

- Test runner menggunakan `node --test tests/*.test.js` (`import { describe, it } from 'node:test'` dan `import assert from 'node:assert/strict'`), bukan Vitest.
- Nilai `0` adalah nilai sah (`valid score`); record `grades` hanya dianggap belum dinilai jika ketiga skor (`attitude_score`, `skill_score`, `activity_score`) bernilai `null`, `undefined`, atau `''`.
- Semua perubahan harus lolos `npm test`, `npm run lint` (`--max-warnings 0`), dan `npm run build`.

---

### Task 1: Modul Helper `gradeTrackingHelper.js` (TDD)

**Files:**
- Create: `src/utils/gradeTrackingHelper.js`
- Test: `tests/gradeTrackingHelper.test.js`

**Interfaces:**
- Consumes: `matchesClass` from `./classHelper.js`
- Produces:
  - `buildGradeTrackingRows({ extracurriculars, enrollments, grades, targetSemester, targetAcademicYear, filters })` → `{ rows, stats }`
  - `formatAllGradeTrackingWhatsApp({ rows, targetSemester, targetAcademicYear })` → `string | null`
  - `formatSingleGradeTrackingWhatsApp({ row, targetSemester, targetAcademicYear })` → `string`

- [ ] **Step 1: Write the failing test**

Buat file `tests/gradeTrackingHelper.test.js`:

```js
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildGradeTrackingRows,
  formatAllGradeTrackingWhatsApp,
  formatSingleGradeTrackingWhatsApp,
} from '../src/utils/gradeTrackingHelper.js'

const sampleEkskuls = [
  {
    id: 'ek-1',
    name: 'Basket',
    coach_id: 'c-1',
    coach: { full_name: 'Budi Santoso' },
    coach2: null,
    coach3: null,
  },
  {
    id: 'ek-2',
    name: 'Pramuka',
    coach_id: 'c-2',
    coach_id_2: 'c-3',
    coach: { full_name: 'Andi Wijaya' },
    coach2: { full_name: 'Siti Aminah' },
    coach3: null,
  },
  {
    id: 'ek-3',
    name: 'Robotik',
    coach_id: 'c-4',
    coach: { full_name: 'Rina Marlina' },
    coach2: null,
    coach3: null,
  },
  {
    id: 'ek-empty',
    name: 'Catur',
    coach_id: 'c-5',
    coach: { full_name: 'Dodi' },
  },
]

const sampleEnrollments = [
  { student_id: 's-1', extracurricular_id: 'ek-1', student: { class: '7A' } },
  { student_id: 's-2', extracurricular_id: 'ek-1', student: { class: '7B' } },
  { student_id: 's-3', extracurricular_id: 'ek-2', student: { class: '8A' } },
  { student_id: 's-4', extracurricular_id: 'ek-2', student: { class: '8B' } },
  { student_id: 's-5', extracurricular_id: 'ek-3', student: { class: '9A' } },
]

const sampleGrades = [
  // ek-1: 0/2 valid (satu row kosong semua null, harus dianggap belum dinilai)
  {
    student_id: 's-1',
    extracurricular_id: 'ek-1',
    semester: 'Akhir Semester Ganjil',
    academic_year: '2026/2027',
    attitude_score: null,
    skill_score: null,
    activity_score: null,
  },
  // ek-2: 1/2 dinilai (nilai 0 harus dihitung sah)
  {
    student_id: 's-3',
    extracurricular_id: 'ek-2',
    semester: 'Akhir Semester Ganjil',
    academic_year: '2026/2027',
    attitude_score: 0,
    skill_score: null,
    activity_score: null,
  },
  // ek-3: 1/1 dinilai lengkap
  {
    student_id: 's-5',
    extracurricular_id: 'ek-3',
    semester: 'Akhir Semester Ganjil',
    academic_year: '2026/2027',
    attitude_score: 85,
    skill_score: 90,
    activity_score: 88,
  },
  // Periode lain tidak boleh terhitung
  {
    student_id: 's-2',
    extracurricular_id: 'ek-1',
    semester: 'Pertengahan Semester Ganjil',
    academic_year: '2026/2027',
    attitude_score: 80,
    skill_score: 80,
    activity_score: 80,
  },
]

describe('gradeTrackingHelper', () => {
  describe('buildGradeTrackingRows', () => {
    it('mengelompokkan status not_started, partial, completed dan mengabaikan ekskul tanpa siswa', () => {
      const { rows, stats } = buildGradeTrackingRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.equal(rows.length, 3)
      // Urutan: not_started -> partial -> completed
      assert.equal(rows[0].id, 'ek-1')
      assert.equal(rows[0].status, 'not_started')
      assert.equal(rows[0].gradedCount, 0)
      assert.equal(rows[0].pendingCount, 2)
      assert.equal(rows[0].percentage, 0)

      assert.equal(rows[1].id, 'ek-2')
      assert.equal(rows[1].status, 'partial')
      assert.equal(rows[1].coachName, 'Andi Wijaya, Siti Aminah')
      assert.equal(rows[1].gradedCount, 1)
      assert.equal(rows[1].pendingCount, 1)
      assert.equal(rows[1].percentage, 50)

      assert.equal(rows[2].id, 'ek-3')
      assert.equal(rows[2].status, 'completed')
      assert.equal(rows[2].gradedCount, 1)
      assert.equal(rows[2].pendingCount, 0)
      assert.equal(rows[2].percentage, 100)

      assert.deepEqual(stats, {
        total: 3,
        completed: 1,
        partial: 1,
        notStarted: 1,
        incompleteCount: 2,
      })
    })

    it('mendukung filter searchQuery, selectedCoach, selectedEkskul, dan selectedClass', () => {
      const byCoach = buildGradeTrackingRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
        filters: { selectedCoach: 'c-3' },
      })
      assert.equal(byCoach.rows.length, 1)
      assert.equal(byCoach.rows[0].id, 'ek-2')

      const bySearch = buildGradeTrackingRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
        filters: { searchQuery: 'budi' },
      })
      assert.equal(bySearch.rows.length, 1)
      assert.equal(bySearch.rows[0].id, 'ek-1')

      const byClass = buildGradeTrackingRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
        filters: { selectedClass: '7A' },
      })
      assert.equal(byClass.rows.length, 1)
      assert.equal(byClass.rows[0].totalStudents, 1)
    })
  })

  describe('formatAllGradeTrackingWhatsApp', () => {
    it('menghasilkan format WhatsApp hanya untuk ekskul yang belum lengkap', () => {
      const { rows } = buildGradeTrackingRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      const text = formatAllGradeTrackingWhatsApp({
        rows,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.ok(text.includes('Akhir Semester Ganjil (2026/2027)'))
      assert.ok(text.includes('*Basket* (Pelatih: Budi Santoso)'))
      assert.ok(text.includes('Belum menilai sama sekali (0/2 siswa)'))
      assert.ok(text.includes('*Pramuka* (Pelatih: Andi Wijaya, Siti Aminah)'))
      assert.ok(text.includes('Sebagian (1/2 siswa dinilai, kurang 1 siswa)'))
      assert.ok(!text.includes('Robotik'))
    })

    it('mengembalikan null jika semua ekskul sudah lengkap', () => {
      const text = formatAllGradeTrackingWhatsApp({
        rows: [
          {
            id: 'ek-3',
            name: 'Robotik',
            coachName: 'Rina Marlina',
            totalStudents: 1,
            gradedCount: 1,
            pendingCount: 0,
            status: 'completed',
          },
        ],
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.equal(text, null)
    })
  })

  describe('formatSingleGradeTrackingWhatsApp', () => {
    it('menghasilkan pesan pengingat personal untuk satu ekskul', () => {
      const text = formatSingleGradeTrackingWhatsApp({
        row: {
          name: 'Basket',
          coachName: 'Budi Santoso',
          totalStudents: 20,
          gradedCount: 0,
          pendingCount: 20,
          status: 'not_started',
        },
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.ok(text.includes('*Halo Budi Santoso,*'))
      assert.ok(text.includes('*Basket*'))
      assert.ok(text.includes('*Akhir Semester Ganjil (2026/2027)*'))
      assert.ok(text.includes('0 dari 20 siswa dinilai (kurang 20 siswa)'))
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/gradeTrackingHelper.test.js`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/utils/gradeTrackingHelper.js`.

- [ ] **Step 3: Write minimal implementation**

Buat file `src/utils/gradeTrackingHelper.js`:

```js
import { matchesClass } from './classHelper.js'

function hasValidGradeScore(grade) {
  return [grade.attitude_score, grade.skill_score, grade.activity_score].some(
    (score) => score !== null && score !== undefined && score !== ''
  )
}

const STATUS_ORDER = {
  not_started: 0,
  partial: 1,
  completed: 2,
}

/**
 * Hitung rekap progres penilaian siswa per ekstrakurikuler untuk periode tertentu.
 */
export function buildGradeTrackingRows({
  extracurriculars = [],
  enrollments = [],
  grades = [],
  targetSemester,
  targetAcademicYear,
  filters = {},
}) {
  const { searchQuery = '', selectedEkskul = '', selectedCoach = '', selectedClass = '' } = filters
  const q = searchQuery.trim().toLowerCase()

  const gradedKeys = new Set()
  grades.forEach((g) => {
    if (
      g.semester === targetSemester &&
      g.academic_year === targetAcademicYear &&
      hasValidGradeScore(g) &&
      g.student_id &&
      g.extracurricular_id
    ) {
      gradedKeys.add(`${g.student_id}::${g.extracurricular_id}`)
    }
  })

  const studentsByEkskul = new Map()
  enrollments.forEach((enr) => {
    if (!enr.student_id || !enr.extracurricular_id) return
    if (selectedClass && !matchesClass(enr.student?.class, selectedClass)) return
    if (!studentsByEkskul.has(enr.extracurricular_id)) {
      studentsByEkskul.set(enr.extracurricular_id, new Set())
    }
    studentsByEkskul.get(enr.extracurricular_id).add(enr.student_id)
  })

  const rows = []

  extracurriculars.forEach((ekskul) => {
    if (selectedEkskul && ekskul.id !== selectedEkskul) return
    if (
      selectedCoach &&
      ekskul.coach_id !== selectedCoach &&
      ekskul.coach_id_2 !== selectedCoach &&
      ekskul.coach_id_3 !== selectedCoach
    ) {
      return
    }

    const enrolledStudents = studentsByEkskul.get(ekskul.id)
    const totalStudents = enrolledStudents ? enrolledStudents.size : 0
    if (totalStudents === 0) return

    const coachName =
      [ekskul.coach?.full_name, ekskul.coach2?.full_name, ekskul.coach3?.full_name]
        .filter(Boolean)
        .join(', ') || '-'

    if (
      q &&
      !ekskul.name?.toLowerCase().includes(q) &&
      !coachName.toLowerCase().includes(q)
    ) {
      return
    }

    let gradedCount = 0
    enrolledStudents.forEach((studentId) => {
      if (gradedKeys.has(`${studentId}::${ekskul.id}`)) {
        gradedCount += 1
      }
    })

    const pendingCount = totalStudents - gradedCount
    const percentage = Math.round((gradedCount / totalStudents) * 100)
    const status =
      gradedCount === 0
        ? 'not_started'
        : gradedCount < totalStudents
          ? 'partial'
          : 'completed'

    rows.push({
      id: ekskul.id,
      name: ekskul.name || 'Ekskul',
      coachName,
      totalStudents,
      gradedCount,
      pendingCount,
      percentage,
      status,
    })
  })

  rows.sort((a, b) => {
    const orderDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    if (orderDiff !== 0) return orderDiff
    if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount
    return a.name.localeCompare(b.name, 'id')
  })

  const completed = rows.filter((r) => r.status === 'completed').length
  const partial = rows.filter((r) => r.status === 'partial').length
  const notStarted = rows.filter((r) => r.status === 'not_started').length

  return {
    rows,
    stats: {
      total: rows.length,
      completed,
      partial,
      notStarted,
      incompleteCount: partial + notStarted,
    },
  }
}

/**
 * Format pesan WhatsApp untuk rekap seluruh ekskul/pelatih yang belum melengkapi penilaian siswa.
 * Mengembalikan null jika seluruh ekskul sudah lengkap.
 */
export function formatAllGradeTrackingWhatsApp({
  rows = [],
  targetSemester,
  targetAcademicYear,
}) {
  const incompleteRows = rows.filter((r) => r.status !== 'completed')
  if (incompleteRows.length === 0) return null

  let text = `*🚨 [LAPORAN PENILAIAN SISWA EKSKUL] 🚨*\n`
  text += `Periode: ${targetSemester} (${targetAcademicYear})\n\n`
  text += `Berikut daftar ekstrakurikuler/pelatih yang belum melengkapi penilaian siswa:\n\n`

  incompleteRows.forEach((r, idx) => {
    text += `${idx + 1}. *${r.name}* (Pelatih: ${r.coachName})\n`
    if (r.status === 'not_started') {
      text += `   - Status: Belum menilai sama sekali (0/${r.totalStudents} siswa)\n`
    } else {
      text += `   - Status: Sebagian (${r.gradedCount}/${r.totalStudents} siswa dinilai, kurang ${r.pendingCount} siswa)\n`
    }
  })

  text += `\nMohon para pelatih terkait segera melengkapi penilaian siswa di aplikasi. Terima kasih.`
  return text
}

/**
 * Format pesan pengingat WhatsApp personal untuk satu ekskul/pelatih.
 */
export function formatSingleGradeTrackingWhatsApp({
  row,
  targetSemester,
  targetAcademicYear,
}) {
  let text = `*Halo ${row.coachName},*\n\n`
  text += `Mohon segera melengkapi penilaian siswa untuk ekstrakurikuler *${row.name}* pada periode *${targetSemester} (${targetAcademicYear})*:\n`
  text += `- Progres saat ini: ${row.gradedCount} dari ${row.totalStudents} siswa dinilai (kurang ${row.pendingCount} siswa).\n\n`
  text += `Silakan input nilai melalui portal pelatih. Terima kasih!`
  return text
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/gradeTrackingHelper.test.js`
Expected: PASS (4/4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/utils/gradeTrackingHelper.js tests/gradeTrackingHelper.test.js
git commit -m "feat: add gradeTrackingHelper for coach student grading tracking and WhatsApp formatting"
```

---

### Task 2: Integrasi Sub-tab Tracking Penilaian & Salin WhatsApp di `RecapManagement.jsx`

**Files:**
- Modify: `src/pages/admin/RecapManagement.jsx` (imports ~line 4, state ~line 351, memos & handlers ~line 1160, search placeholder ~line 1995, toolbar/export/counter ~line 2188-2235, tab `grades` ~line 3011-3075)

**Interfaces:**
- Consumes from `src/utils/gradeTrackingHelper.js`:
  - `buildGradeTrackingRows({ extracurriculars, enrollments, grades, targetSemester, targetAcademicYear, filters })`
  - `formatAllGradeTrackingWhatsApp({ rows, targetSemester, targetAcademicYear })`
  - `formatSingleGradeTrackingWhatsApp({ row, targetSemester, targetAcademicYear })`
- Consumes from `src/utils/gradeUtils.js`:
  - `getDefaultGradeSemester`, `getDefaultAcademicYear`

- [ ] **Step 1: Tambahkan import helper di `src/pages/admin/RecapManagement.jsx`**

Di baris 4 (`src/pages/admin/RecapManagement.jsx`), tambahkan `getDefaultGradeSemester` ke import dari `../../utils/gradeUtils` dan import helper baru:

```js
import { enrichGradeStats, matchesSemesterFilter, getDefaultGradeSemester, getDefaultEvalSemester, getDefaultAcademicYear } from '../../utils/gradeUtils'
import {
  buildGradeTrackingRows,
  formatAllGradeTrackingWhatsApp,
  formatSingleGradeTrackingWhatsApp,
} from '../../utils/gradeTrackingHelper'
```

- [ ] **Step 2: Tambahkan state `gradeViewMode` dan memo/handler tracking**

Di sekitar baris 351 (sejajar dengan `evalViewMode`), tambahkan:

```js
 const [gradeViewMode, setGradeViewMode] = useState('grades') // 'grades' | 'tracking'
```

Di sekitar baris 791 (setelah `gradeReportRows`), tambahkan perhitungan tracking:

```js
 const targetGradeSemester = useMemo(
  () => selectedSemester || getDefaultGradeSemester(),
  [selectedSemester]
 )

 const targetGradeAcademicYear = useMemo(
  () => selectedAcademicYear || getDefaultAcademicYear(),
  [selectedAcademicYear]
 )

 const { rows: gradeTrackingRows, stats: gradeTrackingStats } = useMemo(() => {
  return buildGradeTrackingRows({
   extracurriculars,
   enrollments,
   grades,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
   filters: {
    searchQuery,
    selectedEkskul,
    selectedCoach,
    selectedClass,
   },
  })
 }, [
  extracurriculars,
  enrollments,
  grades,
  targetGradeSemester,
  targetGradeAcademicYear,
  searchQuery,
  selectedEkskul,
  selectedCoach,
  selectedClass,
 ])
```

- [ ] **Step 3: Tambahkan handler WhatsApp & perbarui `exportGradesToExcel`**

Di sekitar baris 1160 (`exportGradesToExcel`), perbarui dan tambahkan handler WhatsApp:

```js
 const exportGradesToExcel = () => {
  if (gradeViewMode === 'tracking') {
   const statusLabel = {
    not_started: 'Belum Menilai',
    partial: 'Sebagian',
    completed: 'Lengkap',
   }
   const rows = gradeTrackingRows.map((r) => [
    r.name,
    r.coachName,
    targetGradeSemester,
    targetGradeAcademicYear,
    r.totalStudents,
    r.gradedCount,
    r.pendingCount,
    `${r.percentage}%`,
    statusLabel[r.status] || r.status,
   ])
   exportToExcel(
    rows,
    ['Ekstrakurikuler', 'Pelatih', 'Semester', 'Tahun Ajaran', 'Siswa Terdaftar', 'Sudah Dinilai', 'Belum Dinilai', 'Progres', 'Status'],
    'Tracking Penilaian Siswa',
    'rekap_tracking_penilaian_siswa.xlsx'
   )
   return
  }

  const rows = gradeReportRows.map(r => [r.nis, r.studentName, r.class, r.ekskulName, r.semester, r.academicYear, r.attitude, r.skill, r.activity, r.avg, r.predikat, r.notes])
  exportToExcel(rows, ['NIS','Nama Siswa','Kelas','Ekstrakurikuler','Semester','Tahun Ajaran','Nilai Sikap','Nilai Keterampilan','Nilai Pengetahuan','Rata-rata','Predikat','Catatan'], 'Laporan Nilai', 'rekap_nilai_siswa.xlsx')
 }

 const copyAllGradeTrackingToWhatsApp = () => {
  const text = formatAllGradeTrackingWhatsApp({
   rows: gradeTrackingRows,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
  })
  if (!text) {
   soundManager.playBlip()
   toast.info('Semua pelatih sudah melengkapi penilaian siswa pada periode ini!')
   return
  }
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success('Rekap penilaian WhatsApp berhasil disalin!', 'Tersalin')
 }

 const copySingleGradeTrackingToWhatsApp = (row) => {
  const text = formatSingleGradeTrackingWhatsApp({
   row,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
  })
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success(`Pengingat untuk ${row.name} berhasil disalin!`, 'Tersalin')
 }
```

- [ ] **Step 4: Perbarui filter, toolbar disabled state, dan counter hasil di `RecapManagement.jsx`**

1. Di filter bar (sekitar baris 2063, agar filter `selectedCoach` juga tersedia di tab `grades` saat `gradeViewMode === 'tracking'`):
   Ubah `{activeTab === 'coachSessions' && (` menjadi `{(activeTab === 'coachSessions' || (activeTab === 'grades' && gradeViewMode === 'tracking')) && (`.
2. Di search placeholder (sekitar baris 1995): tambahkan kondisi `activeTab === 'grades' && gradeViewMode === 'tracking' ? "Cari ekskul atau pelatih..." :`.
3. Di tombol Export Excel `disabled` (baris 2203):
   `(activeTab === 'grades' && (gradeViewMode === 'tracking' ? gradeTrackingRows.length === 0 : gradeReportRows.length === 0)) ||`
4. Di counter baris data (baris 2225):
   `activeTab === 'grades' ? (gradeViewMode === 'tracking' ? gradeTrackingRows.length : gradeReportRows.length) :`

- [ ] **Step 5: Render sub-tab toggle, kartu metrik, banner WhatsApp, dan tabel tracking di `activeTab === 'grades'`**

Di sekitar baris 3011 (`{activeTab === 'grades' && (`), bungkus isi tab `grades` dengan `<div className="space-y-6">`:
- Header sub-tab toggle (`Data Nilai (${gradeReportRows.length})` vs `Tracking Pelatih (${gradeTrackingStats.incompleteCount})`) + badge `Periode Tracking: ${targetGradeSemester} (${targetGradeAcademicYear})`.
- Jika `gradeViewMode === 'grades'`: tampilkan tabel `gradeReportRows` yang sudah ada.
- Jika `gradeViewMode === 'tracking'`: tampilkan:
  1. 4 Kartu Metrik (`Total Ekskul Aktif`, `Lengkap`, `Sebagian`, `Belum Menilai`).
  2. Banner aksi dengan tombol `Salin Laporan WA (Semua)` (`copyAllGradeTrackingToWhatsApp`).
  3. Tabel tracking dengan kolom `No`, `Ekstrakurikuler`, `Pelatih`, `Siswa Terdaftar`, `Sudah Dinilai`, `Belum Dinilai`, `Status`, `Aksi` (tombol `Salin Pengingat` jika `r.status !== 'completed'`, atau teks `Lengkap`).

- [ ] **Step 6: Verifikasi test, lint, dan build**

Run:
```bash
npm test && npm run lint && npm run build
```
Expected: Semua unit test PASS, 0 ESLint warnings/errors, Vite build sukses.

- [ ] **Step 7: Commit**

```bash
git add src/pages/admin/RecapManagement.jsx
git commit -m "feat: add coach student grade tracking sub-tab and WhatsApp recap copy"
```
