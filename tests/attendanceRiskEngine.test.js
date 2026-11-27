import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { evaluateAttendanceRisk } from '../src/utils/attendanceRiskEngine.js'

describe('attendanceRiskEngine', () => {
  it('returns BELUM_ADA_DATA when no attendance records exist', () => {
    const res = evaluateAttendanceRisk({
      ekskul: { id: 'e1', name: 'Futsal', is_mandatory: false },
      studentAtts: []
    })
    assert.equal(res.warningLabel, 'BELUM_ADA_DATA')
    assert.equal(res.isAtRisk, false)
  })

  it('flags TEGURAN for mandatory ekskul when consecutive alpha >= 2', () => {
    const res = evaluateAttendanceRisk({
      ekskul: { id: 'e2', name: 'Pramuka', is_mandatory: true },
      studentAtts: [
        { status: 'hadir', session: { session_date: '2026-10-01' } },
        { status: 'alpha', session: { session_date: '2026-10-08' } },
        { status: 'alpha', session: { session_date: '2026-10-15' } },
      ]
    })
    assert.equal(res.warningLevel, 'TEGURAN')
    assert.equal(res.isAtRisk, true)
    assert.equal(res.consecutiveAlpha, 2)
  })

  it('returns AMAN when student attends consistently', () => {
    const res = evaluateAttendanceRisk({
      ekskul: { id: 'e1', name: 'Futsal', is_mandatory: false },
      studentAtts: [
        { status: 'hadir', session: { session_date: '2026-10-01' } },
        { status: 'hadir', session: { session_date: '2026-10-08' } },
        { status: 'hadir', session: { session_date: '2026-10-15' } },
        { status: 'izin', session: { session_date: '2026-10-22' } },
      ]
    })
    assert.equal(res.warningLevel, null)
    assert.equal(res.warningLabel, 'AMAN')
    assert.equal(res.isAtRisk, false)
  })
})

