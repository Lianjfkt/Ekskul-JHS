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
      studentsByEkskul.set(enr.extracurricular_id, new Map())
    }
    const ekskulStudents = studentsByEkskul.get(enr.extracurricular_id)
    if (!ekskulStudents.has(enr.student_id)) {
      ekskulStudents.set(enr.student_id, {
        studentId: enr.student_id,
        nis: enr.student?.nis || '-',
        fullName: enr.student?.full_name || 'Tanpa Nama',
        studentClass: enr.student?.class || '-',
      })
    }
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

    let gradedCount = 0
    const pendingStudents = []
    enrolledStudents.forEach((studentInfo, studentId) => {
      if (gradedKeys.has(`${studentId}::${ekskul.id}`)) {
        gradedCount += 1
      } else {
        pendingStudents.push({
          ...studentInfo,
          ekskulId: ekskul.id,
          ekskulName: ekskul.name || 'Ekskul',
          coachName,
        })
      }
    })

    pendingStudents.sort((a, b) => {
      const classDiff = a.studentClass.localeCompare(b.studentClass, 'id', { numeric: true })
      if (classDiff !== 0) return classDiff
      return a.fullName.localeCompare(b.fullName, 'id')
    })

    if (
      q &&
      !ekskul.name?.toLowerCase().includes(q) &&
      !coachName.toLowerCase().includes(q) &&
      !pendingStudents.some(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.studentClass.toLowerCase().includes(q)
      )
    ) {
      return
    }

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
      pendingStudents,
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
  const totalPendingStudents = rows.reduce((sum, r) => sum + r.pendingCount, 0)

  return {
    rows,
    stats: {
      total: rows.length,
      completed,
      partial,
      notStarted,
      incompleteCount: partial + notStarted,
      totalPendingStudents,
    },
  }
}

/**
 * Bangun daftar datar siswa yang belum dinilai oleh pelatih untuk periode tertentu.
 */
export function buildUngradedStudentRows({
  extracurriculars = [],
  enrollments = [],
  grades = [],
  targetSemester,
  targetAcademicYear,
  filters = {},
}) {
  const { searchQuery = '', selectedEkskul = '', selectedCoach = '', selectedClass = '' } = filters
  const q = searchQuery.trim().toLowerCase()

  const { rows: trackingRows } = buildGradeTrackingRows({
    extracurriculars,
    enrollments,
    grades,
    targetSemester,
    targetAcademicYear,
    filters: {
      selectedEkskul,
      selectedCoach,
      selectedClass,
    },
  })

  const studentRows = []
  trackingRows.forEach((ekskulRow) => {
    ekskulRow.pendingStudents.forEach((student) => {
      if (
        q &&
        !student.fullName.toLowerCase().includes(q) &&
        !student.nis.toLowerCase().includes(q) &&
        !student.studentClass.toLowerCase().includes(q) &&
        !student.ekskulName.toLowerCase().includes(q) &&
        !student.coachName.toLowerCase().includes(q)
      ) {
        return
      }
      studentRows.push({
        id: `${student.studentId}::${student.ekskulId}`,
        ...student,
      })
    })
  })

  studentRows.sort((a, b) => {
    const ekskulDiff = a.ekskulName.localeCompare(b.ekskulName, 'id')
    if (ekskulDiff !== 0) return ekskulDiff
    const classDiff = a.studentClass.localeCompare(b.studentClass, 'id', { numeric: true })
    if (classDiff !== 0) return classDiff
    return a.fullName.localeCompare(b.fullName, 'id')
  })

  return studentRows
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
  text += `- Progres saat ini: ${row.gradedCount} dari ${row.totalStudents} siswa dinilai (kurang ${row.pendingCount} siswa).\n`

  if (Array.isArray(row.pendingStudents) && row.pendingStudents.length > 0) {
    const maxListed = 25
    const listed = row.pendingStudents.slice(0, maxListed)
    text += `\nDaftar siswa yang belum dinilai:\n`
    listed.forEach((s, idx) => {
      text += `${idx + 1}. ${s.fullName} (${s.studentClass})\n`
    })
    if (row.pendingStudents.length > maxListed) {
      text += `...dan ${row.pendingStudents.length - maxListed} siswa lainnya.\n`
    }
  }

  text += `\nSilakan input nilai melalui portal pelatih. Terima kasih!`
  return text
}
