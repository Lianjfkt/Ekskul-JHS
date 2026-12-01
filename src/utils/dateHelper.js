/**
 * Format Date ke string 'YYYY-MM-DD' menggunakan zona waktu LOKAL (bukan UTC).
 * Menghindari bug pergeseran hari akibat `.toISOString().split('T')[0]` pada zona waktu seperti WIB (UTC+7).
 *
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function formatLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Mengembalikan tanggal hari Senin (awal minggu) pada minggu dari `refDate` dalam format lokal 'YYYY-MM-DD'.
 *
 * @param {Date} [refDate=new Date()]
 * @returns {string}
 */
export function getMondayOfCurrentWeek(refDate = new Date()) {
  const d = new Date(refDate)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  d.setDate(diff)
  d.setHours(0, 0, 0, 0)
  return formatLocalDate(d)
}

/**
 * Mengembalikan tanggal hari Minggu (akhir minggu) pada minggu dari `refDate` dalam format lokal 'YYYY-MM-DD'.
 *
 * @param {Date} [refDate=new Date()]
 * @returns {string}
 */
export function getSundayOfCurrentWeek(refDate = new Date()) {
  const d = new Date(refDate)
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? 0 : 7)
  d.setDate(diff)
  d.setHours(23, 59, 59, 999)
  return formatLocalDate(d)
}
