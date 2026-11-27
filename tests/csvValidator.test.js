import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { checkRequiredColumns, validateStudentRows } from '../src/utils/csvValidator.js'

describe('csvValidator', () => {
  it('detects missing required columns case-insensitively', () => {
    const missing = checkRequiredColumns({ NIS: '12345', full_name: 'Budi' }, ['nis', 'full_name', 'class', 'gender'])
    assert.deepEqual(missing, ['class', 'gender'])
  })

  it('validates student rows into valid, updates, and errors', async () => {
    const rows = [
      { nis: '12345', full_name: 'Andi', class: '7A', gender: 'L', phone: '0812' },
      { nis: '67890', full_name: 'Siti', class: '8B', gender: 'Perempuan', phone: '' },
      { nis: '123', full_name: '', class: '9A', gender: 'X', phone: '' },
      { nis: '12345', full_name: 'Andi Duplikat', class: '7A', gender: 'L', phone: '' },
    ]

    const result = await validateStudentRows(rows, ['67890'])
    assert.equal(result.missingCols.length, 0)
    assert.equal(result.valid.length, 1)
    assert.equal(result.valid[0].gender, 'Laki-laki')
    assert.equal(result.updates.length, 1)
    assert.equal(result.updates[0].nis, '67890')
    assert.equal(result.errors.length, 2)
  })
})

