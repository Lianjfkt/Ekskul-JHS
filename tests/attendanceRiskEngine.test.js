import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isSessionApplicableToStudent,
  calculateTrailingConsecutiveAlpha,
  calculateMaxHistoricalConsecutiveAlpha,
  evaluateAttendanceRisk,
} from '../src/utils/attendanceRiskEngine.js'

describe('attendanceRiskEngine', () => {
  describe('isSessionApplicableToStudent', () => {
    it('returns false when session is missing or unsubmitted without attendances', () => {
      assert.equal(isSessionApplicableToStudent(null, { id: 's1', class: '8A' }), false)
      assert.equal(
        isSessionApplicableToStudent({ id: 'sess-1', attendance_submitted: false }, { id: 's1', class: '8A' }),
        false
      )
    })

    it('returns true for submitted session matching target_class (Roman/Arabic)', () => {
      const session = { id: 'sess-1', attendance_submitted: true, target_class: '8' }
      assert.equal(isSessionApplicableToStudent(session, { id: 's1', class: 'VIII-A' }), true)
      assert.equal(isSessionApplicableToStudent(session, { id: 's2', class: '7A' }), false)
    })

    it('enforces special_training invitation', () => {
      const session = { id: 'sess-1', attendance_submitted: true, is_special_training: true }
      const specialParticipants = [{ session_id: 'sess-1', student_id: 's1' }]
      assert.equal(isSessionApplicableToStudent(session, { id: 's1', class: '8A' }, specialParticipants), true)
      assert.equal(isSessionApplicableToStudent(session, { id: 's2', class: '8A' }, specialParticipants), false)
    })
  })

  describe('consecutive alpha calculators', () => {
    const atts = [
      { status: 'hadir', session: { session_date: '2026-10-01' } },
      { status: 'alpha', session: { session_date: '2026-10-08' } },
      { status: 'alpha', session: { session_date: '2026-10-15' } },
      { status: 'alpha', session: { session_date: '2026-10-22' } },
      { status: 'hadir', session: { session_date: '2026-10-29' } },
      { status: 'alpha', session: { session_date: '2026-11-05' } },
    ]

    it('calculates trailing consecutive alpha from latest session', () => {
      assert.equal(calculateTrailingConsecutiveAlpha(atts), 1)
      assert.equal(calculateTrailingConsecutiveAlpha([]), 0)
    })

    it('calculates max historical consecutive alpha across all sessions', () => {
      assert.equal(calculateMaxHistoricalConsecutiveAlpha(atts), 3)
      assert.equal(calculateMaxHistoricalConsecutiveAlpha([]), 0)
    })
  })

  describe('evaluateAttendanceRisk', () => {
    it('returns BELUM_ADA_DATA when studentAtts is empty', () => {
      const res = evaluateAttendanceRisk({ ekskul: { is_mandatory: true }, studentAtts: [] })
      assert.equal(res.isAtRisk, false)
      assert.equal(res.warningLabel, 'BELUM_ADA_DATA')
      assert.equal(res.total, 0)
    })

    it('flags TEGURAN for mandatory ekskul with 2+ consecutive alpha', () => {
      const res = evaluateAttendanceRisk({
        ekskul: { is_mandatory: true },
        studentAtts: [
          { status: 'hadir', session: { session_date: '2026-10-01' } },
          { status: 'alpha', session: { session_date: '2026-10-08' } },
          { status: 'alpha', session: { session_date: '2026-10-15' } },
        ],
      })
      assert.equal(res.isAtRisk, true)
      assert.equal(res.warningLevel, 'TEGURAN')
      assert.equal(res.consecutiveAlpha, 2)
    })

    it('flags PERINGATAN for elective ekskul with 2 consecutive alpha', () => {
      const res = evaluateAttendanceRisk({
        ekskul: { is_mandatory: false },
        studentAtts: [
          { status: 'hadir', session: { session_date: '2026-10-01' } },
          { status: 'hadir', session: { session_date: '2026-10-08' } },
          { status: 'hadir', session: { session_date: '2026-10-15' } },
          { status: 'hadir', session: { session_date: '2026-10-22' } },
          { status: 'alpha', session: { session_date: '2026-10-29' } },
          { status: 'alpha', session: { session_date: '2026-11-05' } },
        ],
      })
      assert.equal(res.isAtRisk, true)
      assert.equal(res.warningLevel, 'PERINGATAN')
      assert.equal(res.consecutiveAlpha, 2)
    })

    it('returns AMAN when attendance meets target without alpha', () => {
      const res = evaluateAttendanceRisk({
        ekskul: { is_mandatory: true },
        studentAtts: [
          { status: 'hadir', session: { session_date: '2026-10-01' } },
          { status: 'hadir', session: { session_date: '2026-10-08' } },
          { status: 'izin', session: { session_date: '2026-10-15' } },
        ],
      })
      assert.equal(res.isAtRisk, false)
      assert.equal(res.warningLabel, 'AMAN')
    })
  })
})

