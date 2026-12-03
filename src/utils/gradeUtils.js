/**
 * Grade Utilities — Single Source of Truth
 * Kalkulasi rata-rata nilai dan predikat digunakan secara konsisten
 * di seluruh aplikasi: useGrades, ParentDashboard, ParentGrades, dsb.
 */

/**
 * Hitung rata-rata dari score sikap, keterampilan, dan keaktifan.
 * Nilai 0 adalah nilai sah (valid score).
 * Hanya nilai null, undefined, atau string kosong ('') yang diabaikan dari hitungan.
 *
 * @param {number|string|null} attitudeScore
 * @param {number|string|null} skillScore
 * @param {number|string|null} activityScore
 * @returns {number} Rata-rata dibulatkan ke integer
 */
export function calculateAvgScore(attitudeScore, skillScore, activityScore) {
  const scores = [attitudeScore, skillScore, activityScore]
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map((v) => Number(v))
    .filter((v) => !isNaN(v))

  if (scores.length === 0) return 0
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
}

/**
 * Tentukan predikat dari nilai rata-rata.
 * Standar: A >= 90, B >= 75, C >= 60, D < 60
 *
 * @param {number} avg
 * @returns {'A'|'B'|'C'|'D'}
 */
export function getPredikat(avg) {
  if (avg >= 90) return 'A'
  if (avg >= 75) return 'B'
  if (avg >= 60) return 'C'
  return 'D'
}

/**
 * Hitung statistik nilai lengkap dari satu record grade.
 *
 * @param {{ attitude_score?: number|null, skill_score?: number|null, activity_score?: number|null }} grade
 * @returns {{ avg: number, predikat: 'A'|'B'|'C'|'D' }}
 */
export function enrichGradeStats(grade) {
  const avg = calculateAvgScore(grade.attitude_score, grade.skill_score, grade.activity_score)
  return { avg, predikat: getPredikat(avg) }
}

/**
 * Hitung tahun ajaran default: Juli-Des = tahun ajaran baru, Jan-Jun = tahun ajaran lama.
 *
 * @param {Date} [date]
 * @returns {string} Contoh: '2026/2027'
 */
export function getDefaultAcademicYear(date = new Date()) {
  const year = date.getFullYear()
  return date.getMonth() >= 6 ? `${year}/${year + 1}` : `${year - 1}/${year}`
}

/**
 * Tentukan sesi penilaian default berdasarkan bulan berjalan.
 * Jul-Okt: Pertengahan Semester Ganjil, Nov-Des: Akhir Semester Ganjil,
 * Jan-Mar: Pertengahan Semester Genap, Apr-Jun: Akhir Semester Genap.
 *
 * @param {Date} [date]
 * @returns {string}
 */
export function getDefaultGradeSemester(date = new Date()) {
  const month = date.getMonth()
  if (month >= 6 && month <= 9) return 'Pertengahan Semester Ganjil'
  if (month >= 10) return 'Akhir Semester Ganjil'
  if (month >= 0 && month <= 2) return 'Pertengahan Semester Genap'
  return 'Akhir Semester Genap'
}

/**
 * Tentukan semester evaluasi default ('Ganjil' atau 'Genap') berdasarkan bulan berjalan.
 *
 * @param {Date} [date]
 * @returns {'Ganjil'|'Genap'}
 */
export function getDefaultEvalSemester(date = new Date()) {
  return date.getMonth() >= 6 ? 'Ganjil' : 'Genap'
}

/**
 * Konversi string tahun ajaran 'YYYY/YYYY' menjadi rentang tanggal ISO (1 Juli - 30 Juni).
 *
 * @param {string} academicYear
 * @returns {{ startDate: string, endDate: string } | null}
 */
export function getAcademicYearDateRange(academicYear) {
  const match = /^\s*(\d{4})\/(\d{4})\s*$/.exec(academicYear || '')
  if (!match) return null
  return {
    startDate: `${match[1]}-07-01`,
    endDate: `${match[2]}-06-30`,
  }
}

/**
 * Cocokkan semester evaluasi ('Ganjil'/'Genap') dengan filter semester admin
 * yang bisa berupa 'Ganjil', 'Pertengahan Semester Ganjil', 'Akhir Semester Ganjil', dll.
 *
 * @param {string} recordSemester
 * @param {string} selectedFilter
 * @returns {boolean}
 */
export function matchesSemesterFilter(recordSemester, selectedFilter) {
  if (!selectedFilter) return true
  if (recordSemester === selectedFilter) return true
  const rec = (recordSemester || '').toLowerCase()
  const sel = selectedFilter.toLowerCase()
  if (rec === 'ganjil' && sel.includes('ganjil')) return true
  if (rec === 'genap' && sel.includes('genap')) return true
  return false
}

/**
 * Buat kunci unik evaluasi pelatih per ekskul, semester, dan tahun ajaran.
 *
 * @param {string} extracurricularId
 * @param {string} [semester]
 * @param {string} [academicYear]
 * @returns {string}
 */
export function getEvaluationKey(extracurricularId, semester = '', academicYear = '') {
  return `${extracurricularId}_${semester}_${academicYear}`
}

/**
 * Ambil pelatih utama yang tersedia dari data ekstrakurikuler (mendukung fallback coach 2 & 3).
 *
 * @param {object} ekskul
 * @returns {{ id: string, full_name: string } | null}
 */
export function resolvePrimaryCoach(ekskul) {
  if (!ekskul) return null
  const candidates = [
    { obj: ekskul.coach, id: ekskul.coach?.id || ekskul.coach_id },
    { obj: ekskul.coach2, id: ekskul.coach2?.id || ekskul.coach_id_2 },
    { obj: ekskul.coach3, id: ekskul.coach3?.id || ekskul.coach_id_3 },
  ]
  const found = candidates.find((c) => Boolean(c.id))
  if (!found) return null
  return {
    id: found.id,
    full_name: found.obj?.full_name || 'Pelatih Ekskul',
  }
}

export const SEMESTER_ORDER = {
  'Pertengahan Semester Ganjil': 1,
  'Akhir Semester Ganjil': 2,
  'Pertengahan Semester Genap': 3,
  'Akhir Semester Genap': 4,
}

/**
 * Mengurutkan daftar nilai secara kronologis berdasarkan tahun ajaran dan urutan semester.
 *
 * @param {Array} grades
 * @returns {Array}
 */
export function sortGradesChronologically(grades) {
  return [...(grades || [])].sort((a, b) => {
    const yearCmp = (a.academic_year || '').localeCompare(b.academic_year || '')
    if (yearCmp !== 0) return yearCmp
    return (SEMESTER_ORDER[a.semester] || 0) - (SEMESTER_ORDER[b.semester] || 0)
  })
}

/**
 * Validasi input skor (0-100 atau kosong/null).
 *
 * @param {string|number|null|undefined} value
 * @returns {boolean}
 */
export function isValidGradeScoreInput(value) {
  if (value === '' || value === null || value === undefined) return true
  const str = String(value)
  if (!/^\d+$/.test(str)) return false
  const num = parseInt(str, 10)
  return !isNaN(num) && num >= 0 && num <= 100
}

/**
 * Parse input skor menjadi integer (0-100) atau null jika kosong.
 *
 * @param {string|number|null|undefined} value
 * @returns {number|null}
 */
export function parseGradeScoreForSave(value) {
  if (value === '' || value === null || value === undefined) return null
  const str = String(value).trim()
  if (str === '') return null
  const num = parseInt(str, 10)
  if (isNaN(num) || num < 0 || num > 100) return null
  return num
}

/**
 * Cek apakah sebuah skor berada pada rentang skala 1-10 (terindikasi salah skala input).
 * Nilai 0 tidak dianggap skala 1-10 karena 0 tetap 0 jika dikali 10.
 *
 * @param {number|string|null|undefined} score
 * @returns {boolean}
 */
export function isScale1To10Score(score) {
  if (score === '' || score === null || score === undefined) return false
  const num = Number(score)
  return !isNaN(num) && Number.isInteger(num) && num >= 1 && num <= 10
}

/**
 * Cek apakah satu record grade memiliki minimal satu skor berskala 1-10.
 *
 * @param {{ attitude_score?: number|null, skill_score?: number|null, activity_score?: number|null }} grade
 * @returns {boolean}
 */
export function hasScale1To10Score(grade) {
  if (!grade) return false
  return (
    isScale1To10Score(grade.attitude_score) ||
    isScale1To10Score(grade.skill_score) ||
    isScale1To10Score(grade.activity_score)
  )
}

/**
 * Konversi skor skala 1-10 menjadi 10-100 (dikali 10).
 * Skor 0, > 10, atau null/undefined tidak diubah.
 *
 * @param {number|string|null|undefined} score
 * @returns {number|null}
 */
export function convertScoreScale1To10(score) {
  if (score === '' || score === null || score === undefined) return null
  const num = Number(score)
  if (isNaN(num)) return null
  if (num >= 1 && num <= 10) return Math.round(num * 10)
  return num
}

/**
 * Konversi seluruh aspek skor pada satu record grade dari skala 1-10 ke 10-100.
 *
 * @param {{ attitude_score?: number|null, skill_score?: number|null, activity_score?: number|null }} grade
 * @returns {{ attitude_score: number|null, skill_score: number|null, activity_score: number|null }}
 */
export function convertGradeScale1To10(grade) {
  return {
    attitude_score: convertScoreScale1To10(grade?.attitude_score),
    skill_score: convertScoreScale1To10(grade?.skill_score),
    activity_score: convertScoreScale1To10(grade?.activity_score),
  }
}
