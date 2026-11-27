import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeClass, getGradeFromClass, matchesClass } from '../src/utils/classHelper.js'

describe('classHelper', () => {
  describe('normalizeClass', () => {
    it('mengkonversi angka romawi ke angka arab', () => {
      assert.equal(normalizeClass('VIII-A'), '8A')
      assert.equal(normalizeClass('VII A'), '7A')
      assert.equal(normalizeClass('IX-C'), '9C')
      assert.equal(normalizeClass('VIIA'), '7A')
    })

    it('mengkonversi format dengan awalan Kelas/kls', () => {
      assert.equal(normalizeClass('Kelas 8A'), '8A')
      assert.equal(normalizeClass('kls 7-B'), '7B')
    })

    it('menangani input kosong atau null', () => {
      assert.equal(normalizeClass(''), '')
      assert.equal(normalizeClass(null), '')
      assert.equal(normalizeClass(undefined), '')
    })

    it('angka arab langsung dikenali', () => {
      assert.equal(normalizeClass('8A'), '8A')
      assert.equal(normalizeClass('9-B'), '9B')
    })
  })

  describe('getGradeFromClass', () => {
    it('mengekstrak tingkat kelas dengan benar', () => {
      assert.equal(getGradeFromClass('VIII-A'), '8')
      assert.equal(getGradeFromClass('7B'), '7')
      assert.equal(getGradeFromClass('IX'), '9')
    })

    it('mengembalikan string kosong untuk input tidak valid', () => {
      assert.equal(getGradeFromClass(''), '')
    })
  })

  describe('matchesClass', () => {
    it('cocok untuk target all/kosong', () => {
      assert.equal(matchesClass('8A', 'all'), true)
      assert.equal(matchesClass('8A', ''), true)
      assert.equal(matchesClass('8A', 'semua'), true)
      assert.equal(matchesClass('8A', null), true)
    })

    it('cocok untuk target tingkat saja (misal: 8)', () => {
      assert.equal(matchesClass('8A', '8'), true)
      assert.equal(matchesClass('VIII-B', '8'), true)
      assert.equal(matchesClass('7A', '8'), false)
    })

    it('exact match untuk target spesifik', () => {
      assert.equal(matchesClass('8A', '8A'), true)
      assert.equal(matchesClass('8B', '8A'), false)
      assert.equal(matchesClass('VIII-A', '8A'), true)
    })

    it('mendukung multi-target dengan pemisah koma', () => {
      assert.equal(matchesClass('8A', '7, 8'), true)
      assert.equal(matchesClass('9B', '7, 8'), false)
      assert.equal(matchesClass('7A', '7A, 8A'), true)
    })

    it('mengembalikan false untuk studentClass kosong', () => {
      assert.equal(matchesClass('', '8A'), false)
      assert.equal(matchesClass(null, '8'), false)
    })
  })
})

