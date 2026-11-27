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

export const SEMESTER_ORDER = {
  'Pertengahan Semester Ganjil': 1,
  'Akhir Semester Ganjil': 2,
  'Pertengahan Semester Genap': 3,
  'Akhir Semester Genap': 4,
}

/**
 * Urutkan array nilai secara kronologis berdasarkan tahun ajaran dan semester.
 *
 * @param {Array} grades
 * @returns {Array}
 */
export function sortGradesChronologically(grades) {
  return [...grades].sort((a, b) => {
    if (a.academic_year !== b.academic_year) {
      return (a.academic_year || '').localeCompare(b.academic_year || '')
    }
    return (SEMESTER_ORDER[a.semester] || 0) - (SEMESTER_ORDER[b.semester] || 0)
  })
}
