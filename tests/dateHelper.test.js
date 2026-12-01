import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { formatLocalDate, getMondayOfCurrentWeek, getSundayOfCurrentWeek } from '../src/utils/dateHelper.js'

describe('dateHelper', () => {
  it('formatLocalDate memformat tanggal lokal tanpa bergeser ke UTC', () => {
    // 2026-12-01 01:00:00 waktu lokal (di UTC+7 masih 2026-11-30 18:00 UTC)
    const earlyMorning = new Date(2026, 11, 1, 1, 0, 0)
    assert.equal(formatLocalDate(earlyMorning), '2026-12-01')
  })

  it('formatLocalDate mem-pad bulan dan tanggal satu digit', () => {
    const d = new Date(2026, 0, 5, 23, 59, 59)
    assert.equal(formatLocalDate(d), '2026-01-05')
  })

  it('getMondayOfCurrentWeek dan getSundayOfCurrentWeek menghitung rentang Senin-Minggu dengan benar', () => {
    // Rabu, 2 Desember 2026 -> Senin 30 Nov 2026, Minggu 6 Des 2026
    const wed = new Date(2026, 11, 2, 12, 0, 0)
    assert.equal(getMondayOfCurrentWeek(wed), '2026-11-30')
    assert.equal(getSundayOfCurrentWeek(wed), '2026-12-06')
  })

  it('getMondayOfCurrentWeek dan getSundayOfCurrentWeek menangani hari Minggu dengan benar', () => {
    // Minggu, 6 Desember 2026 -> Senin 30 Nov 2026, Minggu 6 Des 2026
    const sun = new Date(2026, 11, 6, 8, 30, 0)
    assert.equal(getMondayOfCurrentWeek(sun), '2026-11-30')
    assert.equal(getSundayOfCurrentWeek(sun), '2026-12-06')
  })
})
