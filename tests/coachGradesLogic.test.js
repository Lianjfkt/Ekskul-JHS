import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isValidGradeScoreInput, hasScale1To10Score, parseGradeScoreForSave } from '../src/utils/gradeUtils.js'

/**
 * Logic unit tests for CoachGrades input handling & serialization
 */
describe('CoachGrades score logic', () => {
  const validateScoreInput = isValidGradeScoreInput
  const parseScoreForSave = parseGradeScoreForSave

  it('allows valid scores between 0 and 100 including 0', () => {
    assert.equal(validateScoreInput('0'), true)
    assert.equal(validateScoreInput('50'), true)
    assert.equal(validateScoreInput('100'), true)
    assert.equal(validateScoreInput(''), true)
  })

  it('rejects invalid scores outside 0-100 and non-digits', () => {
    assert.equal(validateScoreInput('-1'), false)
    assert.equal(validateScoreInput('101'), false)
    assert.equal(validateScoreInput('abc'), false)
    assert.equal(validateScoreInput('50a'), false)
    assert.equal(validateScoreInput(' '), false)
    assert.equal(validateScoreInput('-0'), false)
  })

  it('correctly serializes "0" as 0 (not null) and empty as null', () => {
    assert.strictEqual(parseScoreForSave('0'), 0)
    assert.strictEqual(parseScoreForSave('100'), 100)
    assert.strictEqual(parseScoreForSave('75'), 75)
    assert.strictEqual(parseScoreForSave(''), null)
    assert.strictEqual(parseScoreForSave(null), null)
    assert.strictEqual(parseScoreForSave(undefined), null)
  })

  it('quick assist format converts attendance percentage to string score', () => {
    const attendancePercentage = 85
    const activityScore = attendancePercentage.toString()
    assert.strictEqual(activityScore, '85')
    assert.equal(validateScoreInput(activityScore), true)
    assert.strictEqual(parseScoreForSave(activityScore), 85)
  })

  it('blocks saving when any score is on 1-10 scale', () => {
    assert.equal(hasScale1To10Score({ attitude_score: 8, skill_score: 9, activity_score: 7 }), true)
    assert.equal(hasScale1To10Score({ attitude_score: 80, skill_score: 10, activity_score: 85 }), true)
    assert.equal(hasScale1To10Score({ attitude_score: 80, skill_score: 90, activity_score: 85 }), false)
    assert.equal(hasScale1To10Score({ attitude_score: 0, skill_score: 75, activity_score: 80 }), false)
  })
})
