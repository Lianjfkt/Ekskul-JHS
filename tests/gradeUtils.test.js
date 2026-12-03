import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateAvgScore,
  getPredikat,
  enrichGradeStats,
  getDefaultAcademicYear,
  getDefaultGradeSemester,
  getDefaultEvalSemester,
  getAcademicYearDateRange,
  matchesSemesterFilter,
  getEvaluationKey,
  resolvePrimaryCoach,
  sortGradesChronologically,
  isValidGradeScoreInput,
  parseGradeScoreForSave,
  isScale1To10Score,
  hasScale1To10Score,
  convertScoreScale1To10,
  convertGradeScale1To10,
} from '../src/utils/gradeUtils.js'

describe('gradeUtils', () => {
  describe('calculateAvgScore', () => {
    it('menghitung rata-rata dari ketiga skor', () => {
      assert.equal(calculateAvgScore(80, 90, 70), 80)
    })

    it('mengabaikan nilai null/undefined', () => {
      assert.equal(calculateAvgScore(80, null, null), 80)
      assert.equal(calculateAvgScore(null, null, 90), 90)
      assert.equal(calculateAvgScore(70, 90, undefined), 80)
    })

    it('mengembalikan 0 jika semua skor null', () => {
      assert.equal(calculateAvgScore(null, null, null), 0)
    })

    it('membulatkan rata-rata ke integer', () => {
      // (80 + 81) / 2 = 80.5 → dibulatkan ke 81
      assert.equal(calculateAvgScore(80, 81, null), 81)
    })
  })

  describe('getPredikat', () => {
    it('A untuk nilai >= 90', () => {
      assert.equal(getPredikat(90), 'A')
      assert.equal(getPredikat(100), 'A')
    })

    it('B untuk nilai 75-89', () => {
      assert.equal(getPredikat(75), 'B')
      assert.equal(getPredikat(89), 'B')
    })

    it('C untuk nilai 60-74', () => {
      assert.equal(getPredikat(60), 'C')
      assert.equal(getPredikat(74), 'C')
    })

    it('D untuk nilai < 60', () => {
      assert.equal(getPredikat(59), 'D')
      assert.equal(getPredikat(0), 'D')
    })
  })

  describe('enrichGradeStats', () => {
    it('mengembalikan avg dan predikat yang benar', () => {
      const result = enrichGradeStats({ attitude_score: 95, skill_score: 85, activity_score: null })
      assert.equal(result.avg, 90)
      assert.equal(result.predikat, 'A')
    })

    it('menangani semua skor null', () => {
      const result = enrichGradeStats({ attitude_score: null, skill_score: null, activity_score: null })
      assert.equal(result.avg, 0)
      assert.equal(result.predikat, 'D')
    })
  })

  describe('semester & academic year helpers', () => {
    it('menghitung tahun ajaran dan semester default dengan benar', () => {
      const nov2026 = new Date(2026, 10, 30)
      assert.equal(getDefaultAcademicYear(nov2026), '2026/2027')
      assert.equal(getDefaultGradeSemester(nov2026), 'Akhir Semester Ganjil')
      assert.equal(getDefaultEvalSemester(nov2026), 'Ganjil')

      const aug2026 = new Date(2026, 7, 15)
      assert.equal(getDefaultGradeSemester(aug2026), 'Pertengahan Semester Ganjil')

      const feb2027 = new Date(2027, 1, 10)
      assert.equal(getDefaultAcademicYear(feb2027), '2026/2027')
      assert.equal(getDefaultGradeSemester(feb2027), 'Pertengahan Semester Genap')
      assert.equal(getDefaultEvalSemester(feb2027), 'Genap')

      const may2027 = new Date(2027, 4, 20)
      assert.equal(getDefaultGradeSemester(may2027), 'Akhir Semester Genap')
    })

    it('mengkonversi tahun ajaran ke rentang tanggal ISO', () => {
      assert.deepEqual(getAcademicYearDateRange('2026/2027'), {
        startDate: '2026-07-01',
        endDate: '2027-06-30',
      })
      assert.equal(getAcademicYearDateRange('invalid'), null)
    })

    it('mencocokkan filter semester evaluasi dengan filter admin', () => {
      assert.equal(matchesSemesterFilter('Ganjil', ''), true)
      assert.equal(matchesSemesterFilter('Ganjil', 'Ganjil'), true)
      assert.equal(matchesSemesterFilter('Ganjil', 'Akhir Semester Ganjil'), true)
      assert.equal(matchesSemesterFilter('Ganjil', 'Pertengahan Semester Ganjil'), true)
      assert.equal(matchesSemesterFilter('Ganjil', 'Akhir Semester Genap'), false)
      assert.equal(matchesSemesterFilter('Genap', 'Akhir Semester Genap'), true)
    })

    it('membuat kunci evaluasi per ekskul, semester, dan tahun ajaran', () => {
      assert.equal(getEvaluationKey('eks-1', 'Ganjil', '2026/2027'), 'eks-1_Ganjil_2026/2027')
    })

    it('memilih pelatih utama dengan fallback coach_id_2 dan coach_id_3', () => {
      assert.deepEqual(
        resolvePrimaryCoach({ coach: { id: 'c1', full_name: 'Coach 1' }, coach_id_2: 'c2' }),
        { id: 'c1', full_name: 'Coach 1' }
      )
      assert.deepEqual(
        resolvePrimaryCoach({ coach_id: null, coach2: { id: 'c2', full_name: 'Coach 2' } }),
        { id: 'c2', full_name: 'Coach 2' }
      )
      assert.deepEqual(
        resolvePrimaryCoach({ coach_id_3: 'c3' }),
        { id: 'c3', full_name: 'Pelatih Ekskul' }
      )
      assert.equal(resolvePrimaryCoach({}), null)
    })

    it('mengurutkan nilai secara kronologis berdasarkan tahun ajaran dan semester', () => {
      const sorted = sortGradesChronologically([
        { academic_year: '2026/2027', semester: 'Akhir Semester Genap' },
        { academic_year: '2025/2026', semester: 'Akhir Semester Ganjil' },
        { academic_year: '2026/2027', semester: 'Pertengahan Semester Ganjil' },
      ])
      assert.deepEqual(sorted, [
        { academic_year: '2025/2026', semester: 'Akhir Semester Ganjil' },
        { academic_year: '2026/2027', semester: 'Pertengahan Semester Ganjil' },
        { academic_year: '2026/2027', semester: 'Akhir Semester Genap' },
      ])
    })
  })

  describe('validasi & konversi skala 1-10 ke 10-100', () => {
    it('memvalidasi input skor 0-100 dan kosong', () => {
      assert.equal(isValidGradeScoreInput(''), true)
      assert.equal(isValidGradeScoreInput('0'), true)
      assert.equal(isValidGradeScoreInput('100'), true)
      assert.equal(isValidGradeScoreInput(85), true)
      assert.equal(isValidGradeScoreInput('101'), false)
      assert.equal(isValidGradeScoreInput('-5'), false)
      assert.equal(isValidGradeScoreInput('abc'), false)
    })

    it('mem-parse skor untuk disimpan', () => {
      assert.strictEqual(parseGradeScoreForSave('0'), 0)
      assert.strictEqual(parseGradeScoreForSave('85'), 85)
      assert.strictEqual(parseGradeScoreForSave(''), null)
      assert.strictEqual(parseGradeScoreForSave(null), null)
    })

    it('mendeteksi skor skala 1-10 dengan tepat', () => {
      assert.equal(isScale1To10Score(1), true)
      assert.equal(isScale1To10Score(8), true)
      assert.equal(isScale1To10Score(10), true)
      assert.equal(isScale1To10Score(0), false)
      assert.equal(isScale1To10Score(11), false)
      assert.equal(isScale1To10Score(85), false)
      assert.equal(isScale1To10Score(null), false)
    })

    it('mendeteksi record grade yang memiliki skor skala 1-10', () => {
      assert.equal(hasScale1To10Score({ attitude_score: 8, skill_score: 9, activity_score: 7 }), true)
      assert.equal(hasScale1To10Score({ attitude_score: 80, skill_score: 9, activity_score: 75 }), true)
      assert.equal(hasScale1To10Score({ attitude_score: 80, skill_score: 90, activity_score: 75 }), false)
      assert.equal(hasScale1To10Score({ attitude_score: 0, skill_score: null, activity_score: null }), false)
    })

    it('mengonversi skor skala 1-10 menjadi 10-100 tanpa mengubah skor >= 11 atau 0/null', () => {
      assert.strictEqual(convertScoreScale1To10(8), 80)
      assert.strictEqual(convertScoreScale1To10(10), 100)
      assert.strictEqual(convertScoreScale1To10(1), 10)
      assert.strictEqual(convertScoreScale1To10(0), 0)
      assert.strictEqual(convertScoreScale1To10(85), 85)
      assert.strictEqual(convertScoreScale1To10(null), null)

      assert.deepEqual(
        convertGradeScale1To10({ attitude_score: 8, skill_score: 9, activity_score: 85 }),
        { attitude_score: 80, skill_score: 90, activity_score: 85 }
      )
    })
  })
})

