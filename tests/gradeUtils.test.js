import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { calculateAvgScore, getPredikat, enrichGradeStats } from '../src/utils/gradeUtils.js'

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
})

