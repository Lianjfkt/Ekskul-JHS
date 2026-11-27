import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkRequiredColumns,
  validateStudentRows,
  validateEnrollmentRows,
  STUDENT_REQUIRED_COLS,
} from '../src/utils/csvValidator.js'

describe('csvValidator', () => {
  describe('checkRequiredColumns', () => {
    it('detects missing required columns case-insensitively', () => {
      const missing = checkRequiredColumns({ NIS: '12345', full_name: 'A' }, STUDENT_REQUIRED_COLS)
      assert.deepEqual(missing, ['class', 'gender'])
    })

    it('returns empty array when all required columns exist', () => {
      const missing = checkRequiredColumns(
        { nis: '12345', full_name: 'A', class: '8A', gender: 'L' },
        STUDENT_REQUIRED_COLS
      )
      assert.deepEqual(missing, [])
    })
  })

  describe('validateStudentRows', () => {
    it('separates valid inserts, updates, and errors', async () => {
      const rows = [
        { nis: '12345', full_name: 'Budi', class: '8A', gender: 'L', phone: '08123' },
        { nis: '67890', full_name: 'Siti', class: '7B', gender: 'p' },
        { nis: '123', full_name: '', class: '8A', gender: 'X' },
      ]
      const res = await validateStudentRows(rows, ['67890'])
      assert.equal(res.missingCols.length, 0)
      assert.equal(res.valid.length, 1)
      assert.equal(res.valid[0].gender, 'Laki-laki')
      assert.equal(res.updates.length, 1)
      assert.equal(res.updates[0].gender, 'Perempuan')
      assert.equal(res.errors.length, 1)
      assert.equal(res.errors[0].errors.length, 3)
    })

    it('detects duplicate NIS in the same file', async () => {
      const rows = [
        { nis: '12345', full_name: 'Budi', class: '8A', gender: 'L' },
        { nis: '12345', full_name: 'Budi 2', class: '8A', gender: 'L' },
      ]
      const res = await validateStudentRows(rows, [])
      assert.equal(res.valid.length, 1)
      assert.equal(res.errors.length, 1)
      assert.match(res.errors[0].errors[0], /duplikat/)
    })
  })

  describe('validateEnrollmentRows', () => {
    const ekskuls = [{ id: 'e1', name: 'Futsal' }, { id: 'e2', name: 'Pramuka' }]

    it('validates valid enrollments and suggests closest ekskul name on typo', () => {
      const rows = [
        { nis: '12345', extracurricular_name: 'futsal', semester: 'ganjil', academic_year: '2026/2027' },
        { nis: '99999', extracurricular_name: 'Futsl', semester: 'Catur', academic_year: '2026' },
      ]
      const res = validateEnrollmentRows(rows, ['12345'], ekskuls)
      assert.equal(res.valid.length, 1)
      assert.equal(res.valid[0].extracurricular_id, 'e1')
      assert.equal(res.valid[0].semester, 'Ganjil')
      assert.equal(res.errors.length, 1)
      assert.equal(res.errors[0].errors.length, 4)
      assert.match(res.errors[0].errors[1], /Futsal/)
    })
  })
})

