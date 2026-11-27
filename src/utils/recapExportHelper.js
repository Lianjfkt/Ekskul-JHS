import { addKopSuratToPDF } from './pdfHelper'

export const monthsIndo = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]

export function getMondayOfCurrentWeek() {
  const d = new Date()
  const day = d.getDay()
  const diff = d.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(d.setDate(diff))
  monday.setHours(0, 0, 0, 0)
  return monday.toISOString().split('T')[0]
}

export function getSundayOfCurrentWeek() {
  const monday = new Date(getMondayOfCurrentWeek())
  const sunday = new Date(monday.setDate(monday.getDate() + 6))
  sunday.setHours(23, 59, 59, 999)
  return sunday.toISOString().split('T')[0]
}

export function formatDateIndo(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatMonthYearIndo(yyyymm) {
  if (!yyyymm || yyyymm === 'unknown') return 'Bulan Tidak Diketahui'
  const [year, month] = yyyymm.split('-')
  return `${monthsIndo[parseInt(month, 10) - 1]} ${year}`
}

export function getSessionSemester(dateStr) {
  if (!dateStr) return ''
  const m = new Date(dateStr).getMonth() + 1
  return m >= 7 ? 'Ganjil' : 'Genap'
}

export function getSessionAcademicYear(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  return m >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`
}

export function getSessionPeriodKey(sessionDate) {
  if (!sessionDate) return 'unknown'
  const date = new Date(sessionDate)
  const day = date.getDate()
  const month = date.getMonth()
  const year = date.getFullYear()
  if (day >= 20) {
    const endMonth = (month + 1) % 12
    const endYear = month === 11 ? year + 1 : year
    return `${year}-${String(month + 1).padStart(2, '0')}_${endYear}-${String(endMonth + 1).padStart(2, '0')}`
  }
  const startMonth = (month - 1 + 12) % 12
  const startYear = month === 0 ? year - 1 : year
  return `${startYear}-${String(startMonth + 1).padStart(2, '0')}_${year}-${String(month + 1).padStart(2, '0')}`
}

export function formatPeriodIndo(periodKey) {
  if (!periodKey || periodKey === 'unknown') return 'Periode Tidak Diketahui'
  const parts = periodKey.split('_')
  if (parts.length !== 2) return formatMonthYearIndo(periodKey)
  const [s, e] = parts
  const [sy, sm] = s.split('-')
  const [ey, em] = e.split('-')
  return `20 ${monthsIndo[parseInt(sm, 10) - 1]} ${sy} – 19 ${monthsIndo[parseInt(em, 10) - 1]} ${ey}`
}

export function formatPeriodShortIndo(periodKey) {
  if (!periodKey || periodKey === 'unknown') return 'Periode Tidak Diketahui'
  const parts = periodKey.split('_')
  if (parts.length !== 2) return formatMonthYearIndo(periodKey)
  const [s, e] = parts
  const [, sm] = s.split('-')
  const [ey, em] = e.split('-')
  return `${monthsIndo[parseInt(sm, 10) - 1]} – ${monthsIndo[parseInt(em, 10) - 1]} ${ey}`
}

export function getSessionMonthKey(sessionDate) {
  if (!sessionDate) return 'unknown'
  const d = new Date(sessionDate)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export async function exportAttendanceToPDF(rows, filters = {}) {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const now = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
  const startY = await addKopSuratToPDF(doc, 'landscape')

  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text('REKAPITULASI LAPORAN KEHADIRAN SISWA EKSTRAKURIKULER', 14, startY + 6)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  const filterInfo = [
    filters.ekskul ? `Ekskul: ${filters.ekskul}` : 'Semua Ekskul',
    filters.semester ? `Semester: ${filters.semester}` : '',
    filters.year ? `T.A: ${filters.year}` : ''
  ].filter(Boolean).join(' | ')
  doc.text(`SMP Global Madani  |  ${filterInfo}  |  Dicetak: ${now}`, 14, startY + 12)

  autoTable(doc, {
    startY: startY + 16,
    head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'Ekstrakurikuler', 'Jenis', 'Sesi', 'Hadir', 'Izin', 'Alpa', '% Hadir', 'Status Keaktifan']],
    body: rows.map((r, i) => {
      let statusLabel = 'Sangat Baik'
      if (r.percentage < 60) statusLabel = 'Kritis'
      else if (r.percentage < 75) statusLabel = 'Perlu Perhatian'
      else if (r.percentage < 85) statusLabel = 'Baik'
      return [
        i + 1, r.nis, r.studentName, r.class, r.ekskulName,
        r.isMandatory ? 'Wajib' : 'Pilihan',
        r.total, r.hadir, r.izin, r.alpha, `${r.percentage}%`, statusLabel
      ]
    }),
    headStyles: { fillColor: [41, 128, 185], fontSize: 8.5, halign: 'center' },
    bodyStyles: { fontSize: 8 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 20 },
      2: { cellWidth: 48 },
      3: { halign: 'center', cellWidth: 15 },
      4: { cellWidth: 42 },
      5: { halign: 'center', cellWidth: 18 },
      6: { halign: 'center', cellWidth: 14 },
      7: { halign: 'center', cellWidth: 14 },
      8: { halign: 'center', cellWidth: 14 },
      9: { halign: 'center', cellWidth: 14 },
      10: { halign: 'center', cellWidth: 18 },
      11: { halign: 'center', cellWidth: 32 }
    },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const pct = parseInt(data.row.raw[10], 10)
        if (pct < 60) {
          data.cell.styles.textColor = [192, 57, 43]
          data.cell.styles.fontStyle = 'bold'
        } else if (pct < 75) {
          data.cell.styles.textColor = [211, 84, 0]
        }
      }
    },
    margin: { left: 14, right: 14 }
  })

  const finalY = doc.lastAutoTable.finalY || 160
  if (finalY < 165) {
    const sigY = finalY + 12
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text('Mengetahui,', 25, sigY)
    doc.text('Kepala SMP Global Madani', 25, sigY + 5)
    doc.text('( _________________________ )', 25, sigY + 24)

    doc.text('Bandar Lampung, ' + now, 205, sigY)
    doc.text('Koordinator Kesiswaan / Pembina', 205, sigY + 5)
    doc.text('( _________________________ )', 205, sigY + 24)
  }

  doc.save(`laporan_kehadiran_siswa_${now.replace(/ /g, '_')}.pdf`)
}

export async function exportWarningsToPDF(rows) {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const now = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
  const startY = await addKopSuratToPDF(doc, 'landscape')

  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text('LAPORAN SISWA BERMASALAH & PERINGATAN KETIDAKHADIRAN', 14, startY + 6)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(`SMP Global Madani  |  Laporan Resmi untuk Wali Kelas, Guru BK, Kesiswaan & Kepala Sekolah  |  Dicetak: ${now}`, 14, startY + 12)

  autoTable(doc, {
    startY: startY + 16,
    head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'Ekstrakurikuler', 'Jenis', 'Sesi', 'H/I/A', 'Streak', '% Hadir', 'Status Sanksi', 'Alasan Masalah', 'Rekomendasi Tindak Lanjut']],
    body: rows.map((r, i) => [
      i + 1,
      r.nis,
      r.studentName,
      r.class,
      r.ekskulName,
      r.isMandatory ? 'Wajib' : 'Pilihan',
      r.total,
      `${r.hadir}/${r.izin}/${r.alpha}`,
      `${r.consecutiveAlpha || 0}x`,
      `${r.percentage}%`,
      r.warningLabel,
      (r.warningReasons || []).join('; '),
      r.actionRecommendation || (r.warningLevel === 'TEGURAN' ? 'Panggilan BK & Ortu' : 'Pembinaan Wali Kelas')
    ]),
    headStyles: { fillColor: [185, 28, 28], fontSize: 8, halign: 'center' },
    bodyStyles: { fontSize: 7.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', cellWidth: 16 },
      2: { cellWidth: 32 },
      3: { halign: 'center', cellWidth: 12 },
      4: { cellWidth: 26 },
      5: { halign: 'center', cellWidth: 14 },
      6: { halign: 'center', cellWidth: 12 },
      7: { halign: 'center', cellWidth: 16 },
      8: { halign: 'center', cellWidth: 14 },
      9: { halign: 'center', cellWidth: 16 },
      10: { halign: 'center', cellWidth: 22 },
      11: { cellWidth: 42 },
      12: { cellWidth: 40 }
    },
    alternateRowStyles: { fillColor: [254, 242, 242] },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const status = data.row.raw[10]
        if (status === 'TEGURAN') {
          data.cell.styles.textColor = [185, 28, 28]
          data.cell.styles.fontStyle = 'bold'
        } else if (status === 'PERINGATAN') {
          data.cell.styles.textColor = [180, 83, 9]
        }
      }
    },
    margin: { left: 14, right: 14 }
  })

  const finalY = doc.lastAutoTable.finalY || 160
  if (finalY < 165) {
    const sigY = finalY + 12
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.text('Mengetahui,', 25, sigY)
    doc.text('Kepala SMP Global Madani', 25, sigY + 5)
    doc.text('( _________________________ )', 25, sigY + 24)

    doc.text('Koordinator BK & Kesiswaan,', 205, sigY)
    doc.text('Guru BK / Tim Kesiswaan', 205, sigY + 5)
    doc.text('( _________________________ )', 205, sigY + 24)
  }

  doc.save(`laporan_siswa_bermasalah_${now.replace(/ /g, '_')}.pdf`)
}

