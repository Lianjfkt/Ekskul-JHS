import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeClass, getGradeFromClass, matchesClass } from '../src/utils/classHelper.js'

describe('classHelper', () => {
  it('normalizes Arabic and Roman numeral class formats consistently', () => {
    assert.equal(normalizeClass('VIII-A'), '8A')
    assert.equal(normalizeClass('VII A'), '7A')
    assert.equal(normalizeClass('Kelas 8.1'), '81')
    assert.equal(normalizeClass('IX-C'), '9C')
    assert.equal(normalizeClass('kls 7_b'), '7B')
    assert.equal(normalizeClass(''), '')
    assert.equal(normalizeClass(null), '')
  })

  it('extracts grade level (7, 8, 9) from any class format', () => {
    assert.equal(getGradeFromClass('VII-B'), '7')
    assert.equal(getGradeFromClass('Kelas 8A'), '8')
    assert.equal(getGradeFromClass('IX.2'), '9')
    assert.equal(getGradeFromClass('Unknown'), '')
  })

  it('matches target classes accurately without false prefix matches', () => {
    assert.equal(matchesClass('VIII-A', 'all'), true)
    assert.equal(matchesClass('VIII-A', '8'), true)
    assert.equal(matchesClass('VIII-A', '8A'), true)
    assert.equal(matchesClass('8AB', '8A'), false)
    assert.equal(matchesClass('7A', '7, 8'), true)
    assert.equal(matchesClass('9A', '7, 8'), false)
    assert.equal(matchesClass('', '8A'), false)
  })
})

