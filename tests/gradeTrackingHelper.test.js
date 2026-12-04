import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildGradeTrackingRows,
  buildUngradedStudentRows,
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
  { student_id: 's-1', extracurricular_id: 'ek-1', student: { nis: '1001', full_name: 'Ahmad Fauzi', class: '7A' } },
  { student_id: 's-2', extracurricular_id: 'ek-1', student: { nis: '1002', full_name: 'Bella Safira', class: '7B' } },
  { student_id: 's-3', extracurricular_id: 'ek-2', student: { nis: '1003', full_name: 'Citra Dewi', class: '8A' } },
  { student_id: 's-4', extracurricular_id: 'ek-2', student: { nis: '1004', full_name: 'Doni Pratama', class: '8B' } },
  { student_id: 's-5', extracurricular_id: 'ek-3', student: { nis: '1005', full_name: 'Eka Putri', class: '9A' } },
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
        totalPendingStudents: 3,
      })

      assert.equal(rows[0].pendingStudents.length, 2)
      assert.equal(rows[1].pendingStudents.length, 1)
      assert.equal(rows[1].pendingStudents[0].fullName, 'Doni Pratama')
      assert.equal(rows[2].pendingStudents.length, 0)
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

    it('menyertakan daftar siswa yang belum dinilai jika tersedia', () => {
      const text = formatSingleGradeTrackingWhatsApp({
        row: {
          name: 'Basket',
          coachName: 'Budi Santoso',
          totalStudents: 2,
          gradedCount: 0,
          pendingCount: 2,
          status: 'not_started',
          pendingStudents: [
            { fullName: 'Ahmad Fauzi', studentClass: '7A' },
            { fullName: 'Bella Safira', studentClass: '7B' },
          ],
        },
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.ok(text.includes('Daftar siswa yang belum dinilai:'))
      assert.ok(text.includes('1. Ahmad Fauzi (7A)'))
      assert.ok(text.includes('2. Bella Safira (7B)'))
    })
  })

  describe('buildUngradedStudentRows', () => {
    it('mengembalikan daftar datar siswa yang belum dinilai beserta filter pencarian dan kelas', () => {
      const allPending = buildUngradedStudentRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
      })

      assert.equal(allPending.length, 3)
      assert.deepEqual(
        allPending.map((s) => `${s.ekskulName}:${s.fullName}`),
        ['Basket:Ahmad Fauzi', 'Basket:Bella Safira', 'Pramuka:Doni Pratama']
      )

      const filteredByName = buildUngradedStudentRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
        filters: { searchQuery: 'doni' },
      })
      assert.equal(filteredByName.length, 1)
      assert.equal(filteredByName[0].studentId, 's-4')
      assert.equal(filteredByName[0].coachName, 'Andi Wijaya, Siti Aminah')

      const filteredByNis = buildUngradedStudentRows({
        extracurriculars: sampleEkskuls,
        enrollments: sampleEnrollments,
        grades: sampleGrades,
        targetSemester: 'Akhir Semester Ganjil',
        targetAcademicYear: '2026/2027',
        filters: { searchQuery: '1002' },
      })
      assert.equal(filteredByNis.length, 1)
      assert.equal(filteredByNis[0].fullName, 'Bella Safira')
    })
  })
})
