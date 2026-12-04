import { useState, useEffect, useMemo } from 'react'
import { matchesClass } from '../../utils/classHelper'
import { fetchAllPaginated, withTimeout } from '../../utils/supabaseHelper'
import { enrichGradeStats, matchesSemesterFilter, getDefaultGradeSemester, getDefaultEvalSemester, getDefaultAcademicYear, hasScale1To10Score, isScale1To10Score } from '../../utils/gradeUtils'
import {
  buildGradeTrackingRows,
  buildUngradedStudentRows,
  formatAllGradeTrackingWhatsApp,
  formatSingleGradeTrackingWhatsApp,
} from '../../utils/gradeTrackingHelper'
import { getMondayOfCurrentWeek, getSundayOfCurrentWeek } from '../../utils/dateHelper'
import { supabase } from '../../lib/supabaseClient'
import { 
 Card, 
 CardContent, 
 CardHeader, 
 CardTitle, 
 CardDescription 
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { 
 ClipboardCheck, 
 FileSpreadsheet, 
 Search, 
 Loader2, 
 TrendingUp, 
 Activity, 
 Users, 
 Download,
 CheckCircle,
 AlertCircle,
 AlertTriangle,
 Calendar,
 X,
 BookOpen,
 ShieldAlert,
 BarChart2,
 TrendingDown,
 Minus,
 RefreshCw,
 Star,
 Trash2,
 History,
 Pencil,
 Sparkles,
 Eye
} from 'lucide-react'
import StudentFullGradeHistoryModal from '../../components/admin/StudentFullGradeHistoryModal'
import GradeAuditLogsModal from '../../components/admin/GradeAuditLogsModal'
import EditGradeModal from '../../components/admin/EditGradeModal'
import BulkScaleConvertModal from '../../components/admin/BulkScaleConvertModal'
import { saveAs } from 'file-saver'
import { addKopSuratToPDF } from '../../utils/pdfHelper'
import { isSessionApplicableToStudent, evaluateAttendanceRisk } from '../../utils/attendanceRiskEngine'
import { computeSessionStudentList, formatSessionWhatsAppReport } from '../../utils/sessionAttendanceHelper'
import { exportSessionAttendanceToExcel, exportSessionAttendanceToPDF } from '../../utils/sessionExportHelper'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import {
 ResponsiveContainer,
 BarChart,
 Bar,
 LineChart,
 Line,
 XAxis,
 YAxis,
 Tooltip as RechartsTooltip,
 CartesianGrid,
 Legend
} from 'recharts'

// ─── Helpers ────────────────────────────────────────────────────────────────

const monthsIndo = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember']

function formatDateIndo(dateStr) {
 if (!dateStr) return ''
 const d = new Date(dateStr)
 return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatMonthYearIndo(yyyymm) {
 if (!yyyymm || yyyymm === 'unknown') return 'Bulan Tidak Diketahui'
 const [year, month] = yyyymm.split('-')
 return `${monthsIndo[parseInt(month, 10) - 1]} ${year}`
}

function getSessionSemester(dateStr) {
 if (!dateStr) return ''
 const m = new Date(dateStr).getMonth() + 1
 return m >= 7 ? 'Ganjil' : 'Genap'
}

function getSessionAcademicYear(dateStr) {
 if (!dateStr) return ''
 const d = new Date(dateStr)
 const y = d.getFullYear()
 const m = d.getMonth() + 1
 if (m >= 7) {
  return `${y}/${y + 1}`
 } else {
  return `${y - 1}/${y}`
 }
}

function getSessionPeriodKey(sessionDate) {
 if (!sessionDate) return 'unknown'
 const date = new Date(sessionDate)
 const day = date.getDate()
 const month = date.getMonth()
 const year = date.getFullYear()
 if (day >= 20) {
  const endMonth = (month + 1) % 12
  const endYear = month === 11 ? year + 1 : year
  return `${year}-${String(month+1).padStart(2,'0')}_${endYear}-${String(endMonth+1).padStart(2,'0')}`
 } else {
  const startMonth = (month - 1 + 12) % 12
  const startYear = month === 0 ? year - 1 : year
  return `${startYear}-${String(startMonth+1).padStart(2,'0')}_${year}-${String(month+1).padStart(2,'0')}`
 }
}

function formatPeriodIndo(periodKey) {
 if (!periodKey || periodKey === 'unknown') return 'Periode Tidak Diketahui'
 const parts = periodKey.split('_')
 if (parts.length !== 2) return formatMonthYearIndo(periodKey)
 const [s, e] = parts
 const [sy, sm] = s.split('-')
 const [ey, em] = e.split('-')
 return `20 ${monthsIndo[parseInt(sm,10)-1]} ${sy} – 19 ${monthsIndo[parseInt(em,10)-1]} ${ey}`
}

function formatPeriodShortIndo(periodKey) {
 if (!periodKey || periodKey === 'unknown') return 'Periode Tidak Diketahui'
 const parts = periodKey.split('_')
 if (parts.length !== 2) return formatMonthYearIndo(periodKey)
 const [s, e] = parts
 const [, sm] = s.split('-')
 const [ey, em] = e.split('-')
 return `${monthsIndo[parseInt(sm,10)-1]} – ${monthsIndo[parseInt(em,10)-1]} ${ey}`
}

function getSessionMonthKey(sessionDate) {
 if (!sessionDate) return 'unknown'
 const d = new Date(sessionDate)
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
}

// ─── PDF Export Helpers (Standar Laporan Sekolah) ────────────────────────────

async function exportAttendanceToPDF(rows, filters = {}) {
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
  head: [['No','NIS','Nama Siswa','Kelas','Ekstrakurikuler','Jenis','Sesi','Hadir','Izin','Alpa','% Hadir','Status Keaktifan']],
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

 doc.save(`laporan_kehadiran_siswa_${now.replace(/ /g,'_')}.pdf`)
}

async function exportWarningsToPDF(rows) {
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
  head: [['No','NIS','Nama Siswa','Kelas','Ekstrakurikuler','Jenis','Sesi','H/I/A','Streak','% Hadir','Status Sanksi','Alasan Masalah','Rekomendasi Tindak Lanjut']],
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

 doc.save(`laporan_siswa_bermasalah_${now.replace(/ /g,'_')}.pdf`)
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function RecapManagement() {
 const [loading, setLoading] = useState(true)
 const [activeTab, setActiveTab] = useState('overview')
 const [errorMsg, setErrorMsg] = useState('')
 const [selectedSessionGroup, setSelectedSessionGroup] = useState(null)
 const [auditLogsOpen, setAuditLogsOpen] = useState(false)
 const [selectedHistoryStudent, setSelectedHistoryStudent] = useState(null)
 const [editingGrade, setEditingGrade] = useState(null)
 const [bulkConvertOpen, setBulkConvertOpen] = useState(false)
 const [onlyScale1To10, setOnlyScale1To10] = useState(false)

 // Raw data
 const [extracurriculars, setExtracurriculars] = useState([])
 const [enrollments, setEnrollments] = useState([])
 const [grades, setGrades] = useState([])
 const [sessions, setSessions] = useState([])
 const [attendances, setAttendances] = useState([])
 const [coaches, setCoaches] = useState([])
 const [specialParticipants, setSpecialParticipants] = useState([])
 const [coachEvaluations, setCoachEvaluations] = useState([])

 // Filters
 const [selectedEkskul, setSelectedEkskul] = useState('')
 const [selectedSemester, setSelectedSemester] = useState('')
 const [selectedAcademicYear, setSelectedAcademicYear] = useState('')
 const [selectedClass, setSelectedClass] = useState('')
 const [selectedCoach, setSelectedCoach] = useState('')
 const [selectedMonth, setSelectedMonth] = useState('')
 const [searchQuery, setSearchQuery] = useState('')
 const [warningTypeFilter, setWarningTypeFilter] = useState('') // 'wajib' | 'pilihan' | ''
 const [warningLevelFilter, setWarningLevelFilter] = useState('') // 'TEGURAN' | 'PERINGATAN' | ''
 const [trackingStartDate, setTrackingStartDate] = useState(getMondayOfCurrentWeek())
 const [trackingEndDate, setTrackingEndDate] = useState(getSundayOfCurrentWeek())
 const [evalViewMode, setEvalViewMode] = useState('submitted') // 'submitted' | 'pending'
 const [gradeViewMode, setGradeViewMode] = useState('grades') // 'grades' | 'tracking'
 const [gradeStatusFilter, setGradeStatusFilter] = useState('all') // 'all' | 'graded' | 'ungraded'
 const [selectedTrackingEkskul, setSelectedTrackingEkskul] = useState(null)

 const hasActiveFilters = Boolean(
   searchQuery ||
   selectedEkskul ||
   selectedClass ||
   selectedSemester ||
   selectedAcademicYear ||
   selectedCoach ||
   selectedMonth ||
   warningTypeFilter ||
   warningLevelFilter
 )

 const handleResetFilters = () => {
   soundManager.playBlip?.()
   setSearchQuery('')
   setSelectedEkskul('')
   setSelectedClass('')
   setSelectedSemester('')
   setSelectedAcademicYear('')
   setSelectedCoach('')
   setSelectedMonth('')
   setWarningTypeFilter('')
   setWarningLevelFilter('')
   setOnlyScale1To10(false)
 }

 // Session Attendance tab states
 const [sessionEkskulId, setSessionEkskulId] = useState('')
 const [selectedSessionId, setSelectedSessionId] = useState('')
 const [sessionStatusFilter, setSessionStatusFilter] = useState('all') // 'all' | 'alpha' | 'izin' | 'hadir'
 const [sessionSearch, setSessionSearch] = useState('')
 const [isDeletingSession, setIsDeletingSession] = useState(false)
 const [sessionDeleteConfirmOpen, setSessionDeleteConfirmOpen] = useState(false)

 useEffect(() => {
  fetchData()
 }, [])




  const fetchData = async () => {
   setLoading(true)
   setErrorMsg('')
   try {
    const [
     ekskulRes,
     enrollmentsData,
     gradesData,
     sessionsData,
     attendancesData,
     coachesRes,
     spData,
     evalsData
    ] = await withTimeout(
     Promise.all([
      supabase.from('extracurriculars').select('*, coach:coach_id (id, full_name, email), coach2:coach_id_2 (id, full_name, email), coach3:coach_id_3 (id, full_name, email)').order('name', { ascending: true }),
      fetchAllPaginated((from, to) =>
       supabase.from('enrollments').select('*, student:student_id (id, nis, full_name, class)').eq('status', 'active').range(from, to)
      ),
      fetchAllPaginated((from, to) =>
       supabase.from('grades').select('*, student:student_id (id, nis, full_name, class), extracurricular:extracurricular_id (id, name)').range(from, to)
      ),
      fetchAllPaginated((from, to) =>
       supabase.from('sessions').select(`
         *,
         creator:created_by (id, full_name, email),
         extracurricular:extracurricular_id (
           id,
           name,
           coach:coach_id (id, full_name, email),
           coach2:coach_id_2 (id, full_name, email),
           coach3:coach_id_3 (id, full_name, email)
         ),
         session_coaches (
           id,
           coach:coach_id (id, full_name, email)
         )
       `).order('session_date', { ascending: false }).range(from, to)
      ),
      fetchAllPaginated((from, to) =>
       supabase.from('attendances').select('*, student:student_id (id, nis, full_name, class)').range(from, to)
      ),
      supabase.from('users').select('id, full_name, email').eq('role', 'coach').order('full_name', { ascending: true }),
      fetchAllPaginated((from, to) =>
       supabase.from('special_session_participants').select('*').range(from, to)
      ),
      fetchAllPaginated((from, to) =>
       supabase.from('coach_evaluations').select(`
         *,
         coach:coach_id (id, full_name, email),
         student:student_id (id, nis, full_name, class),
         extracurricular:extracurricular_id (id, name)
       `).order('created_at', { ascending: false }).range(from, to)
      ).catch(() => [])
     ]),
     35000,
     'Gagal memuat rekap data: batas waktu server terlampaui (timeout). Silakan klik Muat Ulang.'
    )

    if (ekskulRes.error) throw ekskulRes.error
    if (coachesRes.error) throw coachesRes.error

    setExtracurriculars(ekskulRes.data || [])
    setEnrollments(enrollmentsData || [])
    setGrades(gradesData || [])
    setSessions(sessionsData || [])
    setAttendances(attendancesData || [])
    setCoaches(coachesRes.data || [])
    setSpecialParticipants(spData || [])
    setCoachEvaluations(evalsData || [])
  } catch (err) {
   console.error('Error fetching recap data:', err.message)
   setErrorMsg('Gagal memuat data laporan: ' + err.message)
  } finally {
   setLoading(false)
  }
 }

 // ─── Derived Filters ───────────────────────────────────────────────────────

 const academicYears = useMemo(() => {
  const years = new Set([...enrollments.map(e => e.academic_year), ...grades.map(g => g.academic_year)])
  return Array.from(years).filter(Boolean).sort()
 }, [enrollments, grades])

 const semesters = useMemo(() => {
  const sem = new Set([...enrollments.map(e => e.semester), ...grades.map(g => g.semester)])
  return Array.from(sem).filter(Boolean).sort()
 }, [enrollments, grades])

 const classList = useMemo(() => {
  const cls = new Set(enrollments.map(e => e.student?.class).filter(Boolean))
  return Array.from(cls).sort()
 }, [enrollments])

 const availablePeriods = useMemo(() => {
  const periods = new Set()
  sessions.forEach(s => { if (s.session_date) periods.add(getSessionPeriodKey(s.session_date)) })
  return Array.from(periods).sort().reverse()
 }, [sessions])

 // ─── Coach Session Helpers ─────────────────────────────────────────────────

 const getSessionCoaches = (session) => {
  if (session.session_coaches && session.session_coaches.length > 0) {
   return session.session_coaches.map(sc => sc.coach).filter(Boolean)
  }
  if (session.creator) return [session.creator]
  if (session.extracurricular?.coach) return [session.extracurricular.coach]
  return [{ id: 'unknown', full_name: 'Tanpa Pelatih', email: '' }]
 }

 const coachSessionReportRows = useMemo(() => {
  const groups = {}
  sessions.forEach(s => {
   const coaches = getSessionCoaches(s)
   const ekskul = s.extracurricular || { id: 'unknown', name: 'Ekskul Tidak Diketahui' }
   const periodKey = getSessionPeriodKey(s.session_date)
   coaches.forEach(coach => {
    const key = `${coach.id}_${ekskul.id}_${periodKey}`
    if (!groups[key]) {
     groups[key] = {
      coachId: coach.id, coachName: coach.full_name, coachEmail: coach.email || '-',
      ekskulId: ekskul.id, ekskulName: ekskul.name,
      periodKey, sessionsCount: 0, sessionsList: []
     }
    }
    groups[key].sessionsCount++
    groups[key].sessionsList.push({
     id: s.id, session_date: s.session_date, topic: s.topic,
     notes: s.notes, is_special_training: s.is_special_training, event_name: s.event_name
    })
   })
  })
  return Object.values(groups).filter(row => {
   const matchCoach = selectedCoach ? row.coachId === selectedCoach : true
   const matchEkskul = selectedEkskul ? row.ekskulId === selectedEkskul : true
   const matchMonth = selectedMonth ? row.periodKey === selectedMonth : true
   const matchSearch = searchQuery
    ? row.coachName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.ekskulName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.sessionsList.some(s => s.topic?.toLowerCase().includes(searchQuery.toLowerCase()))
    : true
   return matchCoach && matchEkskul && matchMonth && matchSearch
  })
 }, [sessions, selectedCoach, selectedEkskul, selectedMonth, searchQuery])

 // ─── Core Computed Metrics ─────────────────────────────────────────────────

 const computedStats = useMemo(() => {
  const totalEnrolled = enrollments.length

  let totalGradeScore = 0, gradeCount = 0
  grades.forEach(g => {
   const { avg } = enrichGradeStats(g)
   totalGradeScore += avg; gradeCount++
  })
  const avgGrade = gradeCount > 0 ? Math.round(totalGradeScore / gradeCount) : 0

  const totalAtts = attendances.length
  const presentAtts = attendances.filter(a => a.status === 'hadir').length
  const attendanceRate = totalAtts > 0 ? Math.round((presentAtts / totalAtts) * 100) : 0

  const attendanceStatsByEkskul = {}
  attendances.forEach(a => {
   const session = sessions.find(s => s.id === a.session_id)
   if (session) {
    const eksId = session.extracurricular_id
    if (!attendanceStatsByEkskul[eksId]) attendanceStatsByEkskul[eksId] = { total: 0, present: 0 }
    attendanceStatsByEkskul[eksId].total++
    if (a.status === 'hadir') attendanceStatsByEkskul[eksId].present++
   }
  })

  const gradeStatsByEkskul = {}
  grades.forEach(g => {
   const { avg } = enrichGradeStats(g)
   if (!gradeStatsByEkskul[g.extracurricular_id]) gradeStatsByEkskul[g.extracurricular_id] = { totalScore: 0, count: 0 }
   gradeStatsByEkskul[g.extracurricular_id].totalScore += avg
   gradeStatsByEkskul[g.extracurricular_id].count++
  })

  const ekskulSummaries = extracurriculars.map(e => {
   const activeSiswa = enrollments.filter(en => en.extracurricular_id === e.id).length
   const sessionsCount = sessions.filter(s => s.extracurricular_id === e.id).length
   const attInfo = attendanceStatsByEkskul[e.id]
   const attendanceRate = attInfo && attInfo.total > 0 ? Math.round((attInfo.present / attInfo.total) * 100) : 0
   const grInfo = gradeStatsByEkskul[e.id]
   const avgGr = grInfo && grInfo.count > 0 ? Math.round(grInfo.totalScore / grInfo.count) : 0
   const coachNames = [e.coach?.full_name, e.coach2?.full_name, e.coach3?.full_name].filter(Boolean).join(', ') || 'Belum ditunjuk'
   return {
    id: e.id, name: e.name, coachName: coachNames, schedule: e.schedule || '-',
    isActive: e.is_active, activeSiswa, sessionsCount, attendanceRate, avgGrade: avgGr,
    isMandatory: e.is_mandatory || false, mandatoryClass: e.mandatory_class || null
   }
  })

  return { totalEnrolled, avgGrade, attendanceRate, ekskulSummaries }
 }, [extracurriculars, enrollments, grades, sessions, attendances])

 // ─── Tab 1: Ekskul Summary ─────────────────────────────────────────────────

 const filteredEkskulSummaries = useMemo(() => {
  return computedStats.ekskulSummaries.filter(e =>
   e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
   e.coachName.toLowerCase().includes(searchQuery.toLowerCase())
  )
 }, [computedStats.ekskulSummaries, searchQuery])

 // ─── Tab: Fill Tracking ───────────────────────────────────────────────────

 const fillTrackingRows = useMemo(() => {
  // Normalisasi tanggal — amankan jika session_date dari DB bertipe timestamptz
  // (format "2026-08-19T00:00:00+07:00" vs string "2026-08-19")
  const normalizeDate = (d) => (d ? String(d).split('T')[0] : d)

  return extracurriculars
   .filter(e => e.is_active)
   .map(e => {
    const ekskulSessions = sessions.filter(s =>
     s.extracurricular_id === e.id &&
     normalizeDate(s.session_date) >= trackingStartDate &&
     normalizeDate(s.session_date) <= trackingEndDate
    )

    let hasUnfilledAttendance = false
    const sessionDetails = ekskulSessions.map(s => {
     const sessionAttendancesCount = attendances.filter(a => a.session_id === s.id).length
     // Fix: cek flag attendance_submitted terlebih dulu.
     // Menangani kasus ekskul tanpa siswa enrolled — pelatih tetap bisa
     // menyimpan absensi dan flag ini di-set true, tapi tabel attendances kosong.
     const isFilled = s.attendance_submitted === true || sessionAttendancesCount > 0
     if (!isFilled) {
      hasUnfilledAttendance = true
     }
     return {
      id: s.id,
      date: s.session_date,
      topic: s.topic || 'Tanpa Topik',
      isFilled
     }
    })

    let status = 'completed' // 'no_session' | 'unfilled_attendance' | 'completed'
    if (ekskulSessions.length === 0) {
     status = 'no_session'
    } else if (hasUnfilledAttendance) {
     status = 'unfilled_attendance'
    }

    const coachNames = [e.coach?.full_name, e.coach2?.full_name, e.coach3?.full_name].filter(Boolean).join(', ') || 'Belum ditunjuk'

    return {
     id: e.id,
     name: e.name,
     coachName: coachNames,
     sessionsCount: ekskulSessions.length,
     sessionDetails,
     status
    }
   })
   .filter(e =>
    e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.coachName.toLowerCase().includes(searchQuery.toLowerCase())
   )
 }, [extracurriculars, sessions, attendances, trackingStartDate, trackingEndDate, searchQuery])

 const trackingStats = useMemo(() => {
  let noSession = 0
  let unfilledAttendance = 0
  let completed = 0
  fillTrackingRows.forEach(r => {
   if (r.status === 'no_session') noSession++
   else if (r.status === 'unfilled_attendance') unfilledAttendance++
   else completed++
  })
  return { total: fillTrackingRows.length, noSession, unfilledAttendance, completed }
 }, [fillTrackingRows])

 // ─── Tab 2: Attendance Report ──────────────────────────────────────────────

 const attendanceReportRows = useMemo(() => {
  return enrollments.map(en => {
   const student = en.student
   const ekskul = extracurriculars.find(e => e.id === en.extracurricular_id)
   if (!student || !ekskul) return null

   // Sesi-sesi ekskul ini yang valid untuk siswa ini
   const validSessions = sessions.filter(s => {
    if (s.extracurricular_id !== ekskul.id) return false

    // Filter sesi berdasarkan semester jika dipilih
    if (selectedSemester) {
     const sem = s.semester || getSessionSemester(s.session_date)
     if (sem && sem !== selectedSemester) return false
    }

    // Filter sesi berdasarkan tahun ajaran jika dipilih
    if (selectedAcademicYear) {
     const yr = s.academic_year || getSessionAcademicYear(s.session_date)
     if (yr && yr !== selectedAcademicYear) return false
    }

    return isSessionApplicableToStudent(s, student, specialParticipants, attendances)
   })

   const validSessionIds = new Set(validSessions.map(s => s.id))
   const studentAtts = attendances.filter(a => a.student_id === student.id && validSessionIds.has(a.session_id))

   const riskEvaluation = evaluateAttendanceRisk({
    student,
    ekskul,
    studentAtts,
    validSessions
   })

   return {
    studentId: student.id,
    nis: student.nis || '-',
    studentName: student.full_name,
    class: student.class || '-',
    ekskulId: ekskul.id,
    ekskulName: ekskul.name,
    semester: en.semester,
    academicYear: en.academic_year,
    isMandatory: riskEvaluation.isMandatory,
    mandatoryClass: ekskul.mandatory_class || null,
    hadir: riskEvaluation.hadir,
    izin: riskEvaluation.izin,
    alpha: riskEvaluation.alpha,
    recordedAlpha: riskEvaluation.recordedAlpha,
    unrecordedAlpha: riskEvaluation.unrecordedAlpha,
    total: riskEvaluation.total,
    percentage: riskEvaluation.percentage,
    consecutiveAlpha: riskEvaluation.consecutiveAlpha,
    maxConsecutiveAlpha: riskEvaluation.maxConsecutiveAlpha,
    warningLevel: riskEvaluation.warningLevel,
    warningLabel: riskEvaluation.warningLabel,
    warningReasons: riskEvaluation.warningReasons,
    actionRecommendation: riskEvaluation.actionRecommendation,
    riskTags: riskEvaluation.riskTags,
    isAtRisk: riskEvaluation.isAtRisk
   }
  }).filter(Boolean).filter(row => {
   const matchEkskul = selectedEkskul ? row.ekskulId === selectedEkskul : true
   const matchSemester = selectedSemester ? row.semester === selectedSemester : true
   const matchYear = selectedAcademicYear ? row.academicYear === selectedAcademicYear : true
   const matchClass = selectedClass ? matchesClass(row.class, selectedClass) : true
   const matchSearch = searchQuery
    ? row.studentName.toLowerCase().includes(searchQuery.toLowerCase()) || row.nis.includes(searchQuery)
    : true
   return matchEkskul && matchSemester && matchYear && matchClass && matchSearch
  })
 }, [enrollments, extracurriculars, attendances, sessions, specialParticipants, selectedEkskul, selectedSemester, selectedAcademicYear, selectedClass, searchQuery])

 const attendanceStats = useMemo(() => {
  const total = attendanceReportRows.length
  if (total === 0) return { total: 0, avgPct: 0, tertib: 0, perluPerhatian: 0, kritis: 0 }
  const totalPct = attendanceReportRows.reduce((acc, r) => acc + r.percentage, 0)
  const avgPct = Math.round(totalPct / total)
  const tertib = attendanceReportRows.filter(r => r.percentage >= 80).length
  const perluPerhatian = attendanceReportRows.filter(r => r.percentage >= 60 && r.percentage < 80).length
  const kritis = attendanceReportRows.filter(r => r.percentage < 60).length
  return { total, avgPct, tertib, perluPerhatian, kritis }
 }, [attendanceReportRows])

 // ─── Tab 3: Grade Report ───────────────────────────────────────────────────

 const targetGradeSemester = useMemo(
  () => selectedSemester || getDefaultGradeSemester(),
  [selectedSemester]
 )

 const targetGradeAcademicYear = useMemo(
  () => selectedAcademicYear || getDefaultAcademicYear(),
  [selectedAcademicYear]
 )

 const ekskulCoachMap = useMemo(() => {
  const map = new Map()
  extracurriculars.forEach((ek) => {
   const coachNames = [ek.coach?.full_name, ek.coach2?.full_name, ek.coach3?.full_name]
    .filter(Boolean)
    .join(', ') || '-'
   map.set(ek.id, {
    coachName: coachNames,
    coachIds: [ek.coach_id, ek.coach_id_2, ek.coach_id_3].filter(Boolean),
   })
  })
  return map
 }, [extracurriculars])

 const gradeReportRows = useMemo(() => {
  return grades
   .filter((g) => {
    const hasAnyScore = [g.attitude_score, g.skill_score, g.activity_score].some(
     (s) => s !== null && s !== undefined && s !== ''
    )
    return hasAnyScore
   })
   .map(g => {
   const { avg, predikat } = enrichGradeStats(g)
   const coachInfo = ekskulCoachMap.get(g.extracurricular_id)
   return {
    id: g.id,
    isUngraded: false,
    studentId: g.student?.id || g.student_id,
    nis: g.student?.nis || '-',
    studentName: g.student?.full_name || 'Unknown',
    class: g.student?.class || '-',
    ekskulId: g.extracurricular_id,
    ekskulName: g.extracurricular?.name || 'Deleted Ekskul',
    coachName: coachInfo?.coachName || '-',
    coachIds: coachInfo?.coachIds || [],
    semester: g.semester,
    academicYear: g.academic_year,
    attitude: g.attitude_score !== null && g.attitude_score !== undefined ? g.attitude_score : '-',
    skill: g.skill_score !== null && g.skill_score !== undefined ? g.skill_score : '-',
    activity: g.activity_score !== null && g.activity_score !== undefined ? g.activity_score : '-',
    attitude_score: g.attitude_score,
    skill_score: g.skill_score,
    activity_score: g.activity_score,
    hasScale1To10: hasScale1To10Score(g),
    avg,
    predikat,
    statusLabel: 'Sudah Dinilai',
    notes: g.notes || '-',
    rawNotes: g.notes || ''
   }
  }).filter(row => {
   const matchEkskul = selectedEkskul ? row.ekskulId === selectedEkskul : true
   const matchCoach = selectedCoach ? row.coachIds.includes(selectedCoach) : true
   const matchSemester = selectedSemester ? row.semester === selectedSemester : true
   const matchYear = selectedAcademicYear ? row.academicYear === selectedAcademicYear : true
   const matchClass = selectedClass ? matchesClass(row.class, selectedClass) : true
   const matchSearch = searchQuery
    ? row.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.nis.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.ekskulName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.coachName.toLowerCase().includes(searchQuery.toLowerCase())
    : true
   return matchEkskul && matchCoach && matchSemester && matchYear && matchClass && matchSearch
  })
 }, [grades, ekskulCoachMap, selectedEkskul, selectedCoach, selectedSemester, selectedAcademicYear, selectedClass, searchQuery])

 const ungradedStudentRows = useMemo(() => {
  return buildUngradedStudentRows({
   extracurriculars,
   enrollments,
   grades,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
   filters: {
    searchQuery,
    selectedEkskul,
    selectedCoach,
    selectedClass,
   },
  })
 }, [
  extracurriculars,
  enrollments,
  grades,
  targetGradeSemester,
  targetGradeAcademicYear,
  searchQuery,
  selectedEkskul,
  selectedCoach,
  selectedClass,
 ])

 const ungradedGradeReportRows = useMemo(() => {
  return ungradedStudentRows.map((u) => ({
   id: `ungraded::${u.id}`,
   isUngraded: true,
   studentId: u.studentId,
   nis: u.nis,
   studentName: u.fullName,
   class: u.studentClass,
   ekskulId: u.ekskulId,
   ekskulName: u.ekskulName,
   coachName: u.coachName,
   semester: targetGradeSemester,
   academicYear: targetGradeAcademicYear,
   attitude: '-',
   skill: '-',
   activity: '-',
   attitude_score: null,
   skill_score: null,
   activity_score: null,
   hasScale1To10: false,
   avg: '-',
   predikat: '-',
   statusLabel: 'Belum Dinilai',
   notes: `Belum dinilai (${u.coachName})`,
   rawNotes: '',
  }))
 }, [ungradedStudentRows, targetGradeSemester, targetGradeAcademicYear])

 const scale1To10Rows = useMemo(
  () => gradeReportRows.filter(r => r.hasScale1To10),
  [gradeReportRows]
 )

 const displayedGradeReportRows = useMemo(() => {
  if (onlyScale1To10) return scale1To10Rows
  if (gradeStatusFilter === 'graded') return gradeReportRows
  if (gradeStatusFilter === 'ungraded') return ungradedGradeReportRows
  return [...gradeReportRows, ...ungradedGradeReportRows]
 }, [onlyScale1To10, scale1To10Rows, gradeStatusFilter, gradeReportRows, ungradedGradeReportRows])

 useEffect(() => {
  if (onlyScale1To10 && scale1To10Rows.length === 0) {
   setOnlyScale1To10(false)
  }
 }, [onlyScale1To10, scale1To10Rows.length])

 const { rows: gradeTrackingRows, stats: gradeTrackingStats } = useMemo(() => {
  return buildGradeTrackingRows({
   extracurriculars,
   enrollments,
   grades,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
   filters: {
    searchQuery,
    selectedEkskul,
    selectedCoach,
    selectedClass,
   },
  })
 }, [
  extracurriculars,
  enrollments,
  grades,
  targetGradeSemester,
  targetGradeAcademicYear,
  searchQuery,
  selectedEkskul,
  selectedCoach,
  selectedClass,
 ])

 // ─── Tab 5: Warning Siswa Bermasalah ──────────────────────────────────────
 const warningRows = useMemo(() => {
  return attendanceReportRows.filter(row => {
   if (!row.isAtRisk || row.total === 0) return false
   const matchType = warningTypeFilter ? (warningTypeFilter === 'wajib' ? row.isMandatory : !row.isMandatory) : true
   const matchLevel = warningLevelFilter ? row.warningLevel === warningLevelFilter : true
   return matchType && matchLevel
  }).sort((a, b) => {
   // TEGURAN dulu, lalu urutkan % kehadiran dari terkecil
   if (a.warningLevel !== b.warningLevel) return a.warningLevel === 'TEGURAN' ? -1 : 1
   return a.percentage - b.percentage
  })
 }, [attendanceReportRows, warningTypeFilter, warningLevelFilter])

 const warningCount = useMemo(() => warningRows.length, [warningRows])
 const teguranCount = useMemo(() => warningRows.filter(r => r.warningLevel === 'TEGURAN').length, [warningRows])
 const peringatanCount = useMemo(() => warningRows.filter(r => r.warningLevel === 'PERINGATAN').length, [warningRows])

 // ─── Tab: Absensi per Sesi ─────────────────────────────────────────────────

 // Active extracurriculars list
 const activeEkskuls = useMemo(() => {
  return extracurriculars.filter(e => e.is_active)
 }, [extracurriculars])

 // Default sessionEkskulId when data loads
 useEffect(() => {
  if (!sessionEkskulId && activeEkskuls.length > 0) {
   setSessionEkskulId(activeEkskuls[0].id)
  }
 }, [activeEkskuls, sessionEkskulId])

 // Sessions of currently selected ekskul, sorted newest first
 const availableEkskulSessions = useMemo(() => {
  if (!sessionEkskulId) return []
  return sessions
   .filter(s => s.extracurricular_id === sessionEkskulId)
   .sort((a, b) => new Date(b.session_date || 0) - new Date(a.session_date || 0))
 }, [sessions, sessionEkskulId])

 // Hitung frekuensi tanggal sesi dalam availableEkskulSessions
 const dateCounts = useMemo(() => {
  const counts = {}
  availableEkskulSessions.forEach(s => {
   if (s.session_date) {
    counts[s.session_date] = (counts[s.session_date] || 0) + 1
   }
  })
  return counts
 }, [availableEkskulSessions])

 // Auto-select latest session when ekskul changes
 useEffect(() => {
  if (availableEkskulSessions.length > 0) {
   const newestFilled = availableEkskulSessions.find(s => {
    return attendances.some(a => a.session_id === s.id)
   })
   setSelectedSessionId(newestFilled ? newestFilled.id : availableEkskulSessions[0].id)
  } else {
   setSelectedSessionId('')
  }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [availableEkskulSessions])

 // Active selected session object
 const currentSelectedSession = useMemo(() => {
  return availableEkskulSessions.find(s => s.id === selectedSessionId) || null
 }, [availableEkskulSessions, selectedSessionId])

 // Active selected ekskul object
 const currentSelectedEkskul = useMemo(() => {
  return extracurriculars.find(e => e.id === sessionEkskulId) || null
 }, [extracurriculars, sessionEkskulId])

 // Coach name of selected session
 const currentSessionCoachName = useMemo(() => {
  if (!currentSelectedEkskul) return '-'
  return currentSelectedEkskul.coach?.full_name || currentSelectedEkskul.coach2?.full_name || '-'
 }, [currentSelectedEkskul])

 // Map of risk evaluations for fast lookup
 const studentRiskMap = useMemo(() => {
  const map = {}
  attendanceReportRows.forEach(row => {
   map[row.studentId] = {
    consecutiveAlpha: row.consecutiveAlpha,
    totalAlpha: row.alpha,
    warningLevel: row.warningLevel,
    actionRecommendation: row.actionRecommendation
   }
  })
  return map
 }, [attendanceReportRows])

 // Computed student list for current session
 const sessionRawStudentRows = useMemo(() => {
  if (!currentSelectedSession || !currentSelectedEkskul) return []
  return computeSessionStudentList({
   session: currentSelectedSession,
   extracurricular: currentSelectedEkskul,
   enrollments,
   attendances,
   specialParticipants,
   studentRiskMap
  })
 }, [currentSelectedSession, currentSelectedEkskul, enrollments, attendances, specialParticipants, studentRiskMap])

 // Stats for current session
 const sessionStats = useMemo(() => {
  const total = sessionRawStudentRows.length
  const hadir = sessionRawStudentRows.filter(r => r.status === 'hadir').length
  const izin = sessionRawStudentRows.filter(r => r.status === 'izin').length
  const alpha = sessionRawStudentRows.filter(r => r.status === 'alpha').length
  const pct = total > 0 ? Math.round((hadir / total) * 100) : 0
  return { total, hadir, izin, alpha, pct }
 }, [sessionRawStudentRows])

 // Filtered student rows (by status pill and search)
 const filteredSessionStudentRows = useMemo(() => {
  return sessionRawStudentRows.filter(r => {
   if (sessionStatusFilter === 'alpha' && r.status !== 'alpha') return false
   if (sessionStatusFilter === 'izin' && r.status !== 'izin') return false
   if (sessionStatusFilter === 'hadir' && r.status !== 'hadir') return false

   if (sessionSearch) {
    const q = sessionSearch.toLowerCase()
    const matchName = r.studentName.toLowerCase().includes(q)
    const matchNis = r.nis.includes(q)
    const matchClass = r.class.toLowerCase().includes(q)
    if (!matchName && !matchNis && !matchClass) return false
   }

   return true
  })
 }, [sessionRawStudentRows, sessionStatusFilter, sessionSearch])

 // ─── Tab 6: Keaktifan Ekskul ───────────────────────────────────────────────

 // Tren sesi per ekskul per bulan
 const ekskulActivityTrend = useMemo(() => {
  // Kumpulkan semua bulan yang ada
  const monthSet = new Set()
  sessions.forEach(s => { if (s.session_date) monthSet.add(getSessionMonthKey(s.session_date)) })
  const sortedMonths = Array.from(monthSet).sort()
  const lastSixMonths = sortedMonths.slice(-6)

  // Per ekskul, hitung sesi per bulan
  return lastSixMonths.map(monthKey => {
   const entry = { monthLabel: formatMonthYearIndo(monthKey) }
   extracurriculars.slice(0, 6).forEach(e => {
    entry[e.name] = sessions.filter(s =>
     s.extracurricular_id === e.id && getSessionMonthKey(s.session_date) === monthKey
    ).length
   })
   return entry
  })
 }, [sessions, extracurriculars])

 // Ranking ekskul keaktifan
 const ekskulActivityRanking = useMemo(() => {
  return extracurriculars.map(e => {
   const ekskulSessions = sessions.filter(s => s.extracurricular_id === e.id)
   const totalSessions = ekskulSessions.length

   // Tren: bandingkan 3 bulan terakhir dengan 3 bulan sebelumnya
   const now = new Date()
   const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1)
   const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, 1)

   const recentCount = ekskulSessions.filter(s => new Date(s.session_date) >= threeMonthsAgo).length
   const prevCount = ekskulSessions.filter(s =>
    new Date(s.session_date) >= sixMonthsAgo && new Date(s.session_date) < threeMonthsAgo
   ).length

   let trend = 'Stabil'
   if (recentCount > prevCount + 1) trend = 'Meningkat'
   else if (recentCount < prevCount - 1) trend = 'Menurun'

   const attInfo = attendances.filter(a => {
    const s = sessions.find(ss => ss.id === a.session_id)
    return s && s.extracurricular_id === e.id
   })
   const avgAtt = attInfo.length > 0
    ? Math.round((attInfo.filter(a => a.status === 'hadir').length / attInfo.length) * 100)
    : 0

   const coachNames = [e.coach?.full_name, e.coach2?.full_name, e.coach3?.full_name].filter(Boolean).join(', ') || 'Belum ditunjuk'

   return {
    id: e.id, name: e.name, coachName: coachNames,
    totalSessions, recentCount, prevCount, trend,
    avgAttendance: avgAtt, isActive: e.is_active
   }
  }).filter(e => {
   return searchQuery ? e.name.toLowerCase().includes(searchQuery.toLowerCase()) : true
  }).sort((a, b) => b.totalSessions - a.totalSessions)
 }, [extracurriculars, sessions, attendances, searchQuery])

 const stagnanCount = useMemo(() =>
  ekskulActivityRanking.filter(e => e.trend === 'Menurun' || e.totalSessions === 0).length,
  [ekskulActivityRanking]
 )

 // Chart data
 const chartData = useMemo(() => {
  return computedStats.ekskulSummaries.slice(0, 8).map(e => ({
   name: e.name,
   'Rata-rata Nilai': e.avgGrade,
   'Persentase Absensi': e.attendanceRate
  }))
 }, [computedStats.ekskulSummaries])

 const coachChartData = useMemo(() => {
  const coachSessionCounts = {}
  sessions.forEach(s => {
   const coaches = getSessionCoaches(s)
   coaches.forEach(coach => {
    if (coach && coach.full_name) {
     coachSessionCounts[coach.full_name] = (coachSessionCounts[coach.full_name] || 0) + 1
    }
   })
  })
  return Object.entries(coachSessionCounts).map(([name, count]) => ({ name, 'Jumlah Sesi': count }))
 }, [sessions])

 // ─── Excel Exports ─────────────────────────────────────────────────────────

 const exportToExcel = async (rows, headers, sheetName, filename) => {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const data = [
   ['YAYASAN PENDIDIKAN GLOBAL MADANI'],
   ['SMP GLOBAL MADANI'],
   ['Jl. Kavling Raya, Pramuka Kel. Rajabasa Kec. Rajabasa Kota Bandar Lampung Provinsi Lampung 35144'],
   ['Telf. 0721-8011325/Faks. 0721-8011329 | www.globalmadani.sch.id | e-mail: ypgm.smp@globalmadani.sch.id'],
   [],
   [sheetName.toUpperCase()],
   [],
   headers,
   ...rows
  ]
  const ws = XLSX.utils.aoa_to_sheet(data)
  const maxCols = headers.length

  ws['!merges'] = [
   { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(maxCols - 1, 1) } },
   { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(maxCols - 1, 1) } },
   { s: { r: 2, c: 0 }, e: { r: 2, c: Math.max(maxCols - 1, 1) } },
   { s: { r: 3, c: 0 }, e: { r: 3, c: Math.max(maxCols - 1, 1) } },
   { s: { r: 5, c: 0 }, e: { r: 5, c: Math.max(maxCols - 1, 1) } }
  ]

  ws['!cols'] = Array(maxCols).fill({ wch: 18 })
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }), filename)
 }

 const exportEkskulToExcel = () => {
  const rows = filteredEkskulSummaries.map(e => [e.name, e.coachName, e.schedule, e.activeSiswa, e.sessionsCount, `${e.attendanceRate}%`, e.avgGrade])
  exportToExcel(rows, ['Nama Ekstrakurikuler','Nama Pelatih','Jadwal','Siswa Aktif','Sesi Terlaksana','Persentase Absensi','Rata-rata Nilai'], 'Ringkasan Ekskul', 'rekap_ekstrakurikuler.xlsx')
 }

 const exportAttendanceToExcel = () => {
  const rows = attendanceReportRows.map(r => [
   r.nis,
   r.studentName,
   r.class,
   r.ekskulName,
   r.isMandatory ? 'Wajib' : 'Pilihan',
   r.semester,
   r.academicYear,
   r.total,
   r.hadir,
   r.izin,
   r.alpha,
   `${r.percentage}%`,
   r.percentage >= 85 ? 'Sangat Baik' : r.percentage >= 75 ? 'Baik' : r.percentage >= 60 ? 'Cukup / Perlu Perhatian' : 'Kritis / Tidak Memenuhi Syarat'
  ])
  exportToExcel(
   rows,
   ['NIS','Nama Siswa','Kelas','Ekstrakurikuler','Jenis','Semester','Tahun Ajaran','Total Sesi Terlaksana','Hadir','Izin','Alpa','% Kehadiran','Status Keaktifan'],
   'Laporan Kehadiran',
   'rekap_kehadiran_siswa.xlsx'
  )
 }

 const exportCoachSessionsToExcel = () => {
  const rows = coachSessionReportRows.map(r => [
   r.coachName, r.coachEmail, r.ekskulName, formatPeriodIndo(r.periodKey), r.sessionsCount,
   r.sessionsList.map(s => {
    const badge = s.is_special_training && s.event_name ? ` [KHUSUS: ${s.event_name}]` : ''
    return `${s.session_date} (${s.topic || 'Sesi Latihan'}${badge})`
   }).join('; ')
  ])
  exportToExcel(rows, ['Nama Pelatih','Email Pelatih','Ekstrakurikuler','Periode','Jumlah Sesi','Daftar Sesi'], 'Laporan Sesi Pelatih', 'rekap_sesi_pelatih.xlsx')
 }

 const exportTrackingToExcel = () => {
  const rows = fillTrackingRows.map(r => [
   r.name,
   r.coachName,
   r.sessionsCount,
   r.status === 'no_session' ? 'Belum Membuat Sesi' : r.status === 'unfilled_attendance' ? 'Absensi Belum Diisi' : 'Lengkap',
   r.sessionDetails.map(s => `${s.date} (${s.isFilled ? 'Lengkap' : 'Belum Absen'})`).join('; ')
  ])
  exportToExcel(
   rows,
   ['Nama Ekstrakurikuler', 'Pelatih', 'Jumlah Sesi', 'Status Pengisian', 'Detail Sesi'],
   'Tracking Pengisian',
   'rekap_tracking_pengisian.xlsx'
  )
 }

 const copyAllToWhatsApp = () => {
  const problematicRows = fillTrackingRows.filter(r => r.status !== 'completed')
  if (problematicRows.length === 0) {
   soundManager.playBlip()
   toast.info('Semua ekskul sudah melengkapi sesi dan absensi!')
   return
  }
  
  let text = `*🚨 [LAPORAN PENGISIAN EKSKUL] 🚨*\n`
  text += `Periode: ${formatDateIndo(trackingStartDate)} s.d. ${formatDateIndo(trackingEndDate)}\n\n`
  text += `Berikut adalah daftar ekskul yang belum melengkapi sesi/absensi:\n\n`
  
  problematicRows.forEach((r, idx) => {
   text += `${idx + 1}. *${r.name}* (Pelatih: ${r.coachName})\n`
   if (r.status === 'no_session') {
    text += `   - Belum membuat sesi pertemuan.\n`
   } else {
    r.sessionDetails.forEach(s => {
     if (!s.isFilled) {
      text += `   - Sesi ${formatDateIndo(s.date)} (${s.topic}): Absensi belum diisi.\n`
     }
    })
   }
  })
  
  text += `\nMohon para pelatih terkait segera melengkapinya di aplikasi. Terima kasih.`
  
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success('Format laporan WhatsApp berhasil disalin!', 'Tersalin')
 }

 const copySingleToWhatsApp = (row) => {
  let text = `*Halo ${row.coachName},*\n\n`
  text += `Mohon segera melengkapi administrasi ekskul *${row.name}* untuk periode ${formatDateIndo(trackingStartDate)} s.d. ${formatDateIndo(trackingEndDate)}:\n`
  
  if (row.status === 'no_session') {
   text += `- Belum membuat sesi pertemuan di rentang tanggal tersebut.\n`
  } else {
   row.sessionDetails.forEach(s => {
    if (!s.isFilled) {
     text += `- Sesi tanggal ${formatDateIndo(s.date)} (${s.topic}): Absensi belum diisi.\n`
    }
   })
  }
  
  text += `\nSilakan melengkapi data tersebut melalui portal pelatih. Terima kasih!`
  
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success(`Pesan pengingat untuk ${row.name} berhasil disalin!`, 'Tersalin')
 }

 const exportGradesToExcel = () => {
  if (gradeViewMode === 'tracking') {
   const statusLabel = {
    not_started: 'Belum Menilai',
    partial: 'Sebagian',
    completed: 'Lengkap',
   }
   const rows = gradeTrackingRows.map((r) => [
    r.name,
    r.coachName,
    targetGradeSemester,
    targetGradeAcademicYear,
    r.totalStudents,
    r.gradedCount,
    r.pendingCount,
    `${r.percentage}%`,
    statusLabel[r.status] || r.status,
   ])
   exportToExcel(
    rows,
    ['Ekstrakurikuler', 'Pelatih', 'Semester', 'Tahun Ajaran', 'Siswa Terdaftar', 'Sudah Dinilai', 'Belum Dinilai', 'Progres', 'Status'],
    'Tracking Penilaian Siswa',
    'rekap_tracking_penilaian_siswa.xlsx'
   )
   return
  }

  const rows = displayedGradeReportRows.map(r => [
   r.nis,
   r.studentName,
   r.class,
   r.ekskulName,
   r.coachName,
   r.semester,
   r.academicYear,
   r.attitude,
   r.skill,
   r.activity,
   r.avg,
   r.predikat,
   r.statusLabel,
   r.notes
  ])
  const suffix = gradeStatusFilter === 'ungraded' ? '_belum_dinilai' : gradeStatusFilter === 'graded' ? '_sudah_dinilai' : ''
  exportToExcel(
   rows,
   ['NIS', 'Nama Siswa', 'Kelas', 'Ekstrakurikuler', 'Pelatih', 'Semester', 'Tahun Ajaran', 'Nilai Sikap', 'Nilai Keterampilan', 'Nilai Pengetahuan', 'Rata-rata', 'Predikat', 'Status Penilaian', 'Catatan'],
   'Laporan Nilai',
   `rekap_nilai_siswa${suffix}.xlsx`
  )
 }

 const copyAllGradeTrackingToWhatsApp = () => {
  const text = formatAllGradeTrackingWhatsApp({
   rows: gradeTrackingRows,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
  })
  if (!text) {
   soundManager.playBlip()
   toast.info('Semua pelatih sudah melengkapi penilaian siswa pada periode ini!')
   return
  }
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success('Rekap penilaian WhatsApp berhasil disalin!', 'Tersalin')
 }

 const copySingleGradeTrackingToWhatsApp = (row) => {
  const text = formatSingleGradeTrackingWhatsApp({
   row,
   targetSemester: targetGradeSemester,
   targetAcademicYear: targetGradeAcademicYear,
  })
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success(`Pengingat untuk ${row.name} berhasil disalin!`, 'Tersalin')
 }

 const exportWarningsToExcel = () => {
  const rows = warningRows.map(r => [
   r.nis,
   r.studentName,
   r.class,
   r.ekskulName,
   r.isMandatory ? 'Wajib' : 'Pilihan',
   r.semester,
   r.academicYear,
   r.total,
   r.hadir,
   r.izin,
   r.alpha,
   `${r.consecutiveAlpha || 0}x`,
   `${r.percentage}%`,
   r.warningLabel,
   (r.warningReasons || []).join('; '),
   r.actionRecommendation || (r.warningLevel === 'TEGURAN' ? 'Panggilan BK & Ortu' : 'Pembinaan Wali Kelas')
  ])
  exportToExcel(rows,
   ['NIS','Nama Siswa','Kelas','Ekstrakurikuler','Jenis','Semester','Tahun Ajaran','Total Sesi','Hadir','Izin','Alpa','Alpa Berturut-turut','% Kehadiran','Status Sanksi','Alasan Masalah','Rekomendasi Tindak Lanjut (BK/Wali Kelas)'],
   'Siswa Bermasalah', 'rekap_siswa_bermasalah_bk.xlsx'
  )
 }

 const exportActivityToExcel = () => {
  const rows = ekskulActivityRanking.map((e, i) => [
   i + 1, e.name, e.coachName, e.totalSessions, e.recentCount, e.prevCount, e.trend, `${e.avgAttendance}%`, e.isActive ? 'Aktif' : 'Non-aktif'
  ])
  exportToExcel(rows,
   ['Ranking','Nama Ekskul','Pelatih','Total Sesi','3 Bulan Terakhir','3 Bulan Sebelumnya','Tren','Rata-rata Kehadiran','Status'],
   'Keaktifan Ekskul', 'rekap_keaktifan_ekskul.xlsx'
  )
 }

 const targetEvalSemester = useMemo(() => {
   if (!selectedSemester) return getDefaultEvalSemester()
   return selectedSemester.toLowerCase().includes('genap') ? 'Genap' : 'Ganjil'
 }, [selectedSemester])

 const targetEvalAcademicYear = useMemo(() => {
   return selectedAcademicYear || getDefaultAcademicYear()
 }, [selectedAcademicYear])

 const filteredCoachEvaluations = useMemo(() => {
   return coachEvaluations.filter((ev) => {
     const matchSearch =
       !searchQuery ||
       ev.coach?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       ev.extracurricular?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       ev.student?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       ev.student?.nis?.toLowerCase().includes(searchQuery.toLowerCase()) ||
       ev.feedback?.toLowerCase().includes(searchQuery.toLowerCase())

     const matchEkskul = !selectedEkskul || ev.extracurricular_id === selectedEkskul
     const matchCoach = !selectedCoach || ev.coach_id === selectedCoach
     const matchClass = !selectedClass || matchesClass(ev.student?.class, selectedClass)
     const matchSemester = matchesSemesterFilter(ev.semester, selectedSemester)
     const matchAcademicYear = !selectedAcademicYear || ev.academic_year === selectedAcademicYear

     return matchSearch && matchEkskul && matchCoach && matchClass && matchSemester && matchAcademicYear
   })
 }, [coachEvaluations, searchQuery, selectedEkskul, selectedCoach, selectedClass, selectedSemester, selectedAcademicYear])

 const { pendingCoachEvaluations, evalTrackingStats } = useMemo(() => {
   const ekskulMap = new Map(extracurriculars.map((e) => [e.id, e]))

   const submittedKeys = new Set()
   coachEvaluations.forEach((ev) => {
     if (
       matchesSemesterFilter(ev.semester, targetEvalSemester) &&
       ev.academic_year === targetEvalAcademicYear
     ) {
       submittedKeys.add(`${ev.student_id}::${ev.extracurricular_id}`)
     }
   })

   const pending = []
   let totalTarget = 0
   let totalSubmitted = 0
   const q = searchQuery.trim().toLowerCase()

   enrollments.forEach((enr) => {
     if (!enr.student_id || !enr.extracurricular_id) return
     const ekskul = ekskulMap.get(enr.extracurricular_id)
     if (!ekskul) return

     const coachNames = [ekskul.coach?.full_name, ekskul.coach2?.full_name, ekskul.coach3?.full_name]
       .filter(Boolean)
       .join(', ') || '-'

     const matchEkskul = !selectedEkskul || enr.extracurricular_id === selectedEkskul
     const matchCoach =
       !selectedCoach ||
       ekskul.coach_id === selectedCoach ||
       ekskul.coach_id_2 === selectedCoach ||
       ekskul.coach_id_3 === selectedCoach
     const matchClass = !selectedClass || matchesClass(enr.student?.class, selectedClass)

     if (!matchEkskul || !matchCoach || !matchClass) return

     totalTarget += 1
     const isSubmitted = submittedKeys.has(`${enr.student_id}::${enr.extracurricular_id}`)
     if (isSubmitted) {
       totalSubmitted += 1
       return
     }

     const studentName = enr.student?.full_name || 'Siswa'
     const studentNis = enr.student?.nis || '-'
     const studentClass = enr.student?.class || '-'
     const ekskulName = ekskul.name || 'Ekskul'

     const matchSearch =
       !q ||
       studentName.toLowerCase().includes(q) ||
       studentNis.toLowerCase().includes(q) ||
       studentClass.toLowerCase().includes(q) ||
       ekskulName.toLowerCase().includes(q) ||
       coachNames.toLowerCase().includes(q)

     if (matchSearch) {
       pending.push({
         id: `${enr.student_id}-${enr.extracurricular_id}`,
         student_id: enr.student_id,
         extracurricular_id: enr.extracurricular_id,
         studentName,
         studentNis,
         studentClass,
         ekskulName,
         coachNames,
         semester: targetEvalSemester,
         academicYear: targetEvalAcademicYear
       })
     }
   })

   pending.sort((a, b) =>
     a.studentClass.localeCompare(b.studentClass) ||
     a.studentName.localeCompare(b.studentName) ||
     a.ekskulName.localeCompare(b.ekskulName)
   )

   const totalPending = Math.max(0, totalTarget - totalSubmitted)
   const completionPct = totalTarget > 0 ? Math.round((totalSubmitted / totalTarget) * 100) : 0

   return {
     pendingCoachEvaluations: pending,
     evalTrackingStats: {
       totalTarget,
       totalSubmitted,
       totalPending,
       completionPct
     }
   }
 }, [
   enrollments,
   extracurriculars,
   coachEvaluations,
   targetEvalSemester,
   targetEvalAcademicYear,
   selectedEkskul,
   selectedCoach,
   selectedClass,
   searchQuery
 ])

 const exportEvaluationsToExcel = () => {
   if (evalViewMode === 'pending') {
     const rows = pendingCoachEvaluations.map((item, idx) => [
       idx + 1,
       item.studentNis,
       item.studentName,
       item.studentClass,
       item.ekskulName,
       item.coachNames,
       item.semester,
       item.academicYear,
       'Belum Mengisi'
     ])
     exportToExcel(
       rows,
       ['No', 'NIS', 'Nama Siswa', 'Kelas', 'Ekstrakurikuler', 'Pelatih', 'Semester', 'Tahun Ajaran', 'Status'],
       'Belum Evaluasi Pelatih',
       `siswa_belum_evaluasi_pelatih_${targetEvalSemester.toLowerCase()}_${targetEvalAcademicYear.replace('/', '-')}.xlsx`
     )
     return
   }

   const rows = filteredCoachEvaluations.map((ev, idx) => [
     idx + 1,
     ev.coach?.full_name || 'Pelatih',
     ev.extracurricular?.name || 'Ekskul',
     ev.student?.full_name || 'Siswa',
     ev.student?.nis || '-',
     ev.student?.class || '-',
     ev.semester || 'Ganjil',
     ev.academic_year || '2024/2025',
     ev.rating,
     ev.feedback || '-',
     ev.created_at ? formatDateIndo(ev.created_at) : '-'
   ])
   exportToExcel(
     rows,
     ['No', 'Nama Pelatih', 'Ekstrakurikuler', 'Nama Siswa', 'NIS', 'Kelas', 'Semester', 'Tahun Ajaran', 'Rating (1-5)', 'Saran & Masukan', 'Tanggal Penilaian'],
     'Evaluasi Pelatih',
     'laporan_evaluasi_pelatih.xlsx'
   )
 }


 const exportCoachSessionsDetailToExcel = async (rowGroup) => {
  const XLSX = await import('xlsx')
  const { coachName, ekskulName, periodKey, sessionsList, ekskulId } = rowGroup
  const totalPeserta = enrollments.filter(en => en.extracurricular_id === ekskulId).length
  const sampleEnroll = enrollments.find(en => en.extracurricular_id === ekskulId)
  const academicYear = sampleEnroll?.academic_year || '2026/2027'
  const semester = sampleEnroll?.semester || 'Genap'
  const periodeLabel = formatPeriodIndo(periodKey)

  const data = [
   ['YAYASAN PENDIDIKAN GLOBAL MADANI'],
   ['SMP GLOBAL MADANI'],
   ['Jl. Kavling Raya, Pramuka Kel. Rajabasa Kec. Rajabasa Kota Bandar Lampung Provinsi Lampung 35144'],
   ['Telf. 0721-8011325/Faks. 0721-8011329 | www.globalmadani.sch.id | e-mail: ypgm.smp@globalmadani.sch.id'],
   [],
   ['DAFTAR HADIR PEMBIMBING EKSTRAKURIKULER'],
   [`SEMESTER ${semester.toUpperCase()} - TAHUN AKADEMIK ${academicYear}`],
   [],
   [`Periode: ${periodeLabel}`],
   [],
   [`Pembimbing : ${coachName}`, '', '', '', `Jenis Ekskul : ${ekskulName}`],
   ['Kelas : 7, 8, 9', '', '', '', `Jumlah Peserta : ${totalPeserta} Siswa`],
   [],
   ['No', 'Hari/Tanggal', 'Waktu', '', 'Materi', 'Tanda Tangan', 'Siswa Tidak Hadir'],
   ['', '', 'Mulai', 'Selesai', '', '', '']
  ]

  sessionsList.forEach((s, index) => {
   const dateObj = new Date(s.session_date)
   const dayName = dateObj.toLocaleDateString('id-ID', { weekday: 'long' })
   const dateStr = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })
   const absentList = attendances
    .filter(a => a.session_id === s.id && a.status !== 'hadir')
    .map(a => a.student?.full_name || '').filter(Boolean).join(', ')
   data.push([
    index + 1, `${dayName}, ${dateStr}`, '15.15', '16.30',
    s.is_special_training ? `[KHUSUS: ${s.event_name}] ${s.topic || '-'}` : (s.topic || '-'),
    '', absentList || 'Nihil'
   ])
  })

  // Add signatures to Excel
  data.push([])
  data.push([])
  const now = new Date()
  const yearStr = now.getFullYear()
  const monthName = monthsIndo[now.getMonth()]
  data.push(['Mengetahui,', '', '', '', `Bandar Lampung,  ${monthName} ${yearStr}`])
  data.push(['Kepala SMP Global Madani', '', '', '', 'Koordinator Ekstrakurikuler'])
  data.push([])
  data.push([])
  data.push([])
  data.push(['Fathul Anwariyah, M.Pd., Gr.', '', '', '', 'Jalian Pebriandy, S.Kom'])
  data.push(['NPGM. 311030987 2 014', '', '', '', 'NPGM. 124090194 1 294'])

  const ws = XLSX.utils.aoa_to_sheet(data)
  ws['!merges'] = [
   { s: { r:0,c:0 }, e: { r:0,c:6 } }, { s: { r:1,c:0 }, e: { r:1,c:6 } },
   { s: { r:2,c:0 }, e: { r:2,c:6 } }, { s: { r:3,c:0 }, e: { r:3,c:6 } },
   { s: { r:5,c:0 }, e: { r:5,c:6 } }, { s: { r:6,c:0 }, e: { r:6,c:6 } },
   { s: { r:8,c:0 }, e: { r:8,c:6 } },
   { s: { r:10,c:0 }, e: { r:10,c:3 } }, { s: { r:10,c:4 }, e: { r:10,c:6 } },
   { s: { r:11,c:0 }, e: { r:11,c:3 } }, { s: { r:11,c:4 }, e: { r:11,c:6 } },
   { s: { r:13,c:0 }, e: { r:14,c:0 } }, { s: { r:13,c:1 }, e: { r:14,c:1 } },
   { s: { r:13,c:2 }, e: { r:13,c:3 } }, { s: { r:13,c:4 }, e: { r:14,c:4 } },
   { s: { r:13,c:5 }, e: { r:14,c:5 } }, { s: { r:13,c:6 }, e: { r:14,c:6 } }
  ]
  ws['!cols'] = [{ wch:6 },{ wch:22 },{ wch:10 },{ wch:10 },{ wch:32 },{ wch:15 },{ wch:30 }]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar Hadir')
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  const sanitize = s => s.replace(/[^a-z0-9]/gi, '_').toLowerCase()
  saveAs(new Blob([wbout], { type: 'application/octet-stream' }),
   `daftar_hadir_${sanitize(coachName)}_${sanitize(ekskulName)}_${sanitize(periodKey)}.xlsx`)
 }

 const exportCoachSessionsDetailToPDF = async (rowGroup) => {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')
  const { coachName, ekskulName, periodKey, sessionsList, ekskulId } = rowGroup

  const totalPeserta = enrollments.filter(en => en.extracurricular_id === ekskulId).length
  const sampleEnroll = enrollments.find(en => en.extracurricular_id === ekskulId)
  const academicYear = sampleEnroll?.academic_year || '2026/2027'
  const semester = sampleEnroll?.semester || 'Genap'
  const periodeLabel = formatPeriodIndo(periodKey)

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

  // Add Kop Surat
  const startY = await addKopSuratToPDF(doc, 'portrait')

  // Title
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('DAFTAR HADIR PEMBIMBING EKSTRAKURIKULER SMP GLOBAL MADANI', 105, startY + 6, { align: 'center' })
  doc.text(`SEMESTER ${semester.toUpperCase()} TAHUN AKADEMIK ${academicYear}`, 105, startY + 11, { align: 'center' })
  doc.text(`Periode: ${periodeLabel}`, 105, startY + 18, { align: 'center' })

  // Metadata Box Table
  const metadataRows = [
   [`Tutor : ${coachName}`, `Jenis Ekskul : ${ekskulName}`],
   [`Kelas : 7, 8, 9`, `Jumlah Peserta : ${totalPeserta}`]
  ]

  autoTable(doc, {
   startY: startY + 23,
   body: metadataRows,
   theme: 'grid',
   styles: { fontSize: 9, cellPadding: 2.5, textColor: [0, 0, 0], fontStyle: 'bold' },
   columnStyles: {
    0: { width: 95 },
    1: { width: 95 }
   },
   tableLineColor: [0, 0, 0],
   tableLineWidth: 0.3,
   margin: { left: 10, right: 10 }
  })

  // Main Sessions Table
  const tableData = sessionsList.map((s, index) => {
   const dateObj = new Date(s.session_date)
   const dayName = dateObj.toLocaleDateString('id-ID', { weekday: 'long' })
   const dateStr = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })
   const absentList = attendances
    .filter(a => a.session_id === s.id && a.status !== 'hadir')
    .map(a => a.student?.full_name || '').filter(Boolean).join(', ')
   return [
    index + 1,
    `${dayName}, ${dateStr}`,
    '7, 8, 9',
    '15.15',
    '16.30',
    s.is_special_training ? `[KHUSUS: ${s.event_name}] ${s.topic || '-'}` : (s.topic || '-'),
    '',
    absentList || 'Nihil'
   ]
  })

  autoTable(doc, {
   startY: doc.lastAutoTable.finalY + 4,
   head: [
    [
     { content: 'No', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
     { content: 'Tanggal', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
     { content: 'Kelas', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
     { content: 'Waktu', colSpan: 2, styles: { halign: 'center' } },
     { content: 'Materi', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
     { content: 'Tanda Tangan', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
     { content: 'Siswa Tidak Hadir', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } }
    ],
    ['Mulai', 'Selesai']
   ],
   body: tableData,
   theme: 'grid',
   styles: { fontSize: 8.5, textColor: [0, 0, 0], cellPadding: 2 },
   headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: 0.3, lineColor: [0, 0, 0] },
   columnStyles: {
    0: { width: 8, halign: 'center' },
    1: { width: 25, halign: 'center' },
    2: { width: 12, halign: 'center' },
    3: { width: 13, halign: 'center' },
    4: { width: 13, halign: 'center' },
    5: { width: 62 },
    6: { width: 22 },
    7: { width: 35 }
   },
   tableLineColor: [0, 0, 0],
   tableLineWidth: 0.3,
   margin: { left: 10, right: 10 }
  })

  // Signatures
  const finalY = doc.lastAutoTable.finalY + 12
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')

  const now = new Date()
  const yearStr = now.getFullYear()
  const monthName = monthsIndo[now.getMonth()]

  doc.text('Mengetahui,', 25, finalY)
  doc.text('Kepala SMP Global Madani', 25, finalY + 4)

  doc.text(`Bandar Lampung,  ${monthName} ${yearStr}`, 130, finalY)
  doc.text('Koordinator Ekstrakurikuler', 130, finalY + 4)

  doc.setFont('helvetica', 'bold')
  doc.text('Fathul Anwariyah, M.Pd., Gr.', 25, finalY + 28)
  doc.text('Jalian Pebriandy, S.Kom', 130, finalY + 28)

  doc.setFont('helvetica', 'normal')
  doc.text('NPGM. 311030987 2 014', 25, finalY + 32)
  doc.text('NPGM. 124090194 1 294', 130, finalY + 32)

  const sanitize = s => s.replace(/[^a-z0-9]/gi, '_').toLowerCase()
  doc.save(`laporan_absensi_pelatih_${sanitize(coachName)}_${sanitize(ekskulName)}_${sanitize(periodKey)}.pdf`)
 }

 const exportCoachSessionsFrequencyToPDF = async () => {
  const { default: jsPDF } = await import('jspdf')
  const { default: autoTable } = await import('jspdf-autotable')

  const targetPeriod = selectedMonth || availablePeriods[0]
  if (!targetPeriod) {
   soundManager.playError()
   toast.warning("Tidak ada periode absensi pelatih yang tersedia.")
   return
  }

  const parts = targetPeriod.split('_')
  let periodTitle = ''
  if (parts.length === 2) {
   const [s, e] = parts
   const [, sm] = s.split('-')
   const [ey, em] = e.split('-')
   const startM = monthsIndo[parseInt(sm, 10) - 1].toUpperCase()
   const endM = monthsIndo[parseInt(em, 10) - 1].toUpperCase()
   if (startM === endM) {
    periodTitle = `BULAN ${startM} TAHUN ${ey}`
   } else {
    periodTitle = `BULAN ${startM} – ${endM} TAHUN ${ey}`
   }
  } else {
   const [year, month] = targetPeriod.split('-')
   const mName = monthsIndo[parseInt(month, 10) - 1].toUpperCase()
   periodTitle = `BULAN ${mName} TAHUN ${year}`
  }

  // Grouping and filtering sessions for targetPeriod
  const groups = {}
  sessions.forEach(s => {
   if (!s.session_date) return
   const periodKey = getSessionPeriodKey(s.session_date)
   if (periodKey !== targetPeriod) return

   const coaches = getSessionCoaches(s)
   const ekskul = s.extracurricular || { id: 'unknown', name: 'Ekskul Tidak Diketahui' }
   coaches.forEach(coach => {
    const key = `${coach.id}_${ekskul.id}`
    if (!groups[key]) {
     groups[key] = {
      coachName: coach.full_name,
      ekskulName: ekskul.name,
      sessionsCount: 0
     }
    }
    groups[key].sessionsCount++
   })
  })

  const reportRows = Object.values(groups).sort((a, b) => a.coachName.localeCompare(b.coachName))
  if (reportRows.length === 0) {
   soundManager.playBlip()
   toast.info("Tidak ada data kehadiran pelatih pada periode ini.")
   return
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

  // Add Kop Surat
  const startY = await addKopSuratToPDF(doc, 'portrait')

  // Titles
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('REKAP KEHADIRAN PELATIH EKSTRAKURIKULER', 105, startY + 6, { align: 'center' })
  doc.text('SMP GLOBAL MADANI', 105, startY + 11, { align: 'center' })
  doc.text(periodTitle, 105, startY + 16, { align: 'center' })

  // Prepare table data
  let totalSessions = 0
  const tableData = reportRows.map((row, index) => {
   totalSessions += row.sessionsCount
   return [
    index + 1,
    row.coachName,
    row.ekskulName,
    row.sessionsCount
   ]
  })

  // Add TOTAL row at the bottom
  tableData.push([
   { content: 'TOTAL', colSpan: 3, styles: { halign: 'center', fontStyle: 'bold' } },
   { content: totalSessions, styles: { halign: 'center', fontStyle: 'bold' } }
  ])

  autoTable(doc, {
   startY: startY + 22,
   head: [
    [
     { content: 'No.', styles: { halign: 'center', valign: 'middle' } },
     { content: 'PEMBINA', styles: { halign: 'center', valign: 'middle' } },
     { content: 'EKSTRAKURIKULER', styles: { halign: 'center', valign: 'middle' } },
     { content: 'FREKUENSI', styles: { halign: 'center', valign: 'middle' } }
    ]
   ],
   body: tableData,
   theme: 'grid',
   styles: { fontSize: 9.5, textColor: [0, 0, 0], cellPadding: 3 },
   headStyles: { fillColor: [181, 172, 137], textColor: [0, 0, 0], fontStyle: 'bold', lineWidth: 0.3, lineColor: [0, 0, 0] },
   columnStyles: {
    0: { width: 12, halign: 'center' },
    1: { width: 90 },
    2: { width: 63 },
    3: { width: 25, halign: 'center' }
   },
   tableLineColor: [0, 0, 0],
   tableLineWidth: 0.3,
   margin: { left: 10, right: 10 }
  })

  // Signatures
  const finalY = doc.lastAutoTable.finalY + 12
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')

  const now = new Date()
  const yearStr = now.getFullYear()
  const monthName = monthsIndo[now.getMonth()]

  doc.text('Mengetahui,', 25, finalY)
  doc.text('Kepala SMP Global Madani', 25, finalY + 5)

  doc.text(`Bandar Lampung, ${now.getDate()} ${monthName} ${yearStr}`, 125, finalY)
  doc.text('Koordinator Ekstrakurikuler', 125, finalY + 5)

  doc.setFont('helvetica', 'bold')
  doc.text('Fathul Anwariyah, M.Pd., Gr.', 25, finalY + 30)
  doc.text('Jalian Pebriandy, S.Kom', 125, finalY + 30)

  doc.setFont('helvetica', 'normal')
  doc.text('NPGM. 311030987 2 014', 25, finalY + 34)
  doc.text('NPGM. 124090194 1 294', 125, finalY + 34)

  const sanitize = s => s.replace(/[^a-z0-9]/gi, '_').toLowerCase()
  doc.save(`rekap_frekuensi_kehadiran_pelatih_${sanitize(targetPeriod)}.pdf`)
 }

 // ─── Session Attendance Action Handlers ────────────────────────────────────

 const handleCopySessionWAReport = () => {
  if (!currentSelectedSession || !currentSelectedEkskul) return
  const absentStudents = sessionRawStudentRows.filter(r => r.status === 'alpha')
  const text = formatSessionWhatsAppReport({
   ekskul: currentSelectedEkskul,
   session: currentSelectedSession,
   coachName: currentSessionCoachName,
   stats: sessionStats,
   absentStudents
  })
  navigator.clipboard.writeText(text)
  soundManager.playCoin()
  toast.success('Format Laporan WhatsApp untuk BK & Kepsek berhasil disalin ke clipboard!', 'Tersalin')
 }

 const handleExportSessionPDF = () => {
  if (!currentSelectedSession || !currentSelectedEkskul) return
  exportSessionAttendanceToPDF({
   session: currentSelectedSession,
   extracurricular: currentSelectedEkskul,
   coachName: currentSessionCoachName,
   rows: sessionRawStudentRows,
   stats: sessionStats
  })
  soundManager.playCoin()
  toast.success('Dokumen PDF Berita Acara Sesi berhasil diunduh!', 'Sukses')
 }

 const handleExportSessionExcel = () => {
  if (!currentSelectedSession || !currentSelectedEkskul) return
  exportSessionAttendanceToExcel({
   session: currentSelectedSession,
   extracurricular: currentSelectedEkskul,
   coachName: currentSessionCoachName,
   rows: sessionRawStudentRows,
   stats: sessionStats
  })
  soundManager.playCoin()
  toast.success('File Excel Rekap Sesi berhasil diunduh!', 'Sukses')
 }

 const fetchRecapData = fetchData

 const handleAdminDeleteSession = async (sessionId) => {
  if (!sessionId) return
  setIsDeletingSession(true)
  try {
   const { error } = await supabase
    .from('sessions')
    .delete()
    .eq('id', sessionId)

   if (error) throw error

   toast.success('Sesi latihan dan data absensi terkait berhasil dihapus.', 'Penghapusan Berhasil')
   soundManager.playCoin()
   setSessionDeleteConfirmOpen(false)
   setSelectedSessionId('')
   await fetchRecapData()
  } catch (err) {
   console.error('Gagal menghapus sesi:', err)
   toast.error('Gagal menghapus sesi: ' + err.message, 'Terjadi Kesalahan')
  } finally {
   setIsDeletingSession(false)
  }
 }

 // ─── Loading State ─────────────────────────────────────────────────────────

 if (loading) {
  return (
   <div className="flex flex-col items-center justify-center py-32 space-y-4">
    <Loader2 className="w-10 h-10 text-pixel-blue animate-spin" />
    <p className="text-pixel-lavender font-retro text-lg">Memuat formulir rekap & laporan...</p>
   </div>
  )
 }

 // ─── Shared Filter UI ──────────────────────────────────────────────────────

 const tabs = [
  { id: 'overview', label: 'Ringkasan Ekskul' },
  { id: 'fillTracking', label: 'Tracking Pengisian' },
  { id: 'sessionAttendance', label: '📅 Absensi per Sesi' },
  { id: 'warnings', label: `⚠️ Siswa Bermasalah${warningRows.length > 0 ? ` (${warningRows.length})` : ''}` },
  { id: 'attendance', label: 'Laporan Absensi Siswa' },
  { id: 'grades', label: 'Laporan Nilai Siswa' },
  { id: 'coachSessions', label: 'Kehadiran Pelatih' },
  { id: 'activity', label: '📈 Keaktifan Ekskul' },
  { id: 'coachEvaluations', label: `⭐ Evaluasi Pelatih${coachEvaluations.length > 0 ? ` (${coachEvaluations.length})` : ''}` },
 ]

 const resetFilters = (tabId) => {
  setSearchQuery(''); setSelectedEkskul(''); setSelectedSemester(''); setSelectedAcademicYear('')
  setSelectedCoach(''); setSelectedMonth(''); setWarningTypeFilter(''); setWarningLevelFilter('')
  setSelectedClass('')
  setActiveTab(tabId)
 }

 return (
  <div className="space-y-8 pb-12">
   {/* Header Banner */}
   <div className="bg-pixel-navy p-6 md:p-8 rounded-none text-pixel-white shadow-pixel-sm border-3 border-pixel-gray flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
    <div className="absolute right-0 top-0 opacity-5 pointer-events-none transform translate-x-12 -translate-y-12 scale-150">
     <FileSpreadsheet className="w-80 h-80" />
    </div>
    <div className="relative z-10 space-y-2">
     <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-3">
      <ClipboardCheck className="w-8 h-8 text-pixel-blue" />
      Rekapitulasi &amp; Laporan Sekolah
     </h1>
     <p className="text-pixel-peach max-w-2xl text-sm md:text-base">
      Laporan kehadiran siswa, keaktifan ekskul, sesi pelatih, dan peringatan otomatis untuk siswa yang perlu perhatian.
     </p>
    </div>
   </div>

   {errorMsg && (
    <div className="bg-pixel-red/10 border border-rose-200 text-rose-700 p-4 rounded-none flex items-center gap-3 shadow-pixel-sm">
     <AlertCircle className="w-5 h-5 text-pixel-red shrink-0" />
     <p className="font-retro text-lg">{errorMsg}</p>
    </div>
   )}

   {/* Stats Cards */}
   <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
    <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden hover:brightness-110 transition-shadow">
     <CardContent className="p-5 flex items-center justify-between">
      <div className="space-y-1">
       <p className="font-retro text-base text-pixel-lavender">Total Keikutsertaan</p>
       <h3 className="text-3xl font-extrabold text-pixel-white">{computedStats.totalEnrolled}</h3>
       <p className="text-xs text-pixel-lavender">Siswa aktif terdaftar</p>
      </div>
      <div className="p-3 rounded-none bg-pixel-blue/10 text-pixel-blue"><Users className="w-6 h-6" /></div>
     </CardContent>
    </Card>

    <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden hover:brightness-110 transition-shadow">
     <CardContent className="p-5 flex items-center justify-between">
      <div className="space-y-1">
       <p className="font-retro text-base text-pixel-lavender">Rata-rata Kehadiran</p>
       <h3 className="text-3xl font-extrabold text-cyan-500">{computedStats.attendanceRate}%</h3>
       <p className="text-xs text-pixel-lavender">Seluruh sesi ekskul</p>
      </div>
      <div className="p-3 rounded-none bg-cyan-50 text-cyan-600"><Activity className="w-6 h-6" /></div>
     </CardContent>
    </Card>

    <Card className={`border-pixel-gray/30 shadow-pixel-sm overflow-hidden hover:brightness-110 transition-shadow ${teguranCount > 0 ? 'bg-rose-50/5 border-rose-500/30' : 'bg-pixel-panel'}`}>
     <CardContent className="p-5 flex items-center justify-between">
      <div className="space-y-1">
       <p className="font-retro text-base text-pixel-lavender">Siswa Bermasalah</p>
       <h3 className={`text-3xl font-extrabold ${teguranCount > 0 ? 'text-pixel-red' : warningCount > 0 ? 'text-pixel-orange' : 'text-pixel-green'}`}>
        {warningCount}
       </h3>
       <p className="text-xs text-pixel-lavender">{teguranCount} teguran, {warningCount - teguranCount} peringatan</p>
      </div>
      <div className={`p-3 rounded-none ${teguranCount > 0 ? 'bg-pixel-red/10 text-pixel-red' : 'bg-amber-50 text-amber-600'}`}>
       <ShieldAlert className="w-6 h-6" />
      </div>
     </CardContent>
    </Card>

    <Card className={`border-pixel-gray/30 shadow-pixel-sm overflow-hidden hover:brightness-110 transition-shadow ${stagnanCount > 0 ? 'bg-amber-50/5' : 'bg-pixel-panel'}`}>
     <CardContent className="p-5 flex items-center justify-between">
      <div className="space-y-1">
       <p className="font-retro text-base text-pixel-lavender">Ekskul Stagnan/Turun</p>
       <h3 className={`text-3xl font-extrabold ${stagnanCount > 0 ? 'text-pixel-orange' : 'text-pixel-green'}`}>{stagnanCount}</h3>
       <p className="text-xs text-pixel-lavender">Sesi menurun / belum mulai</p>
      </div>
      <div className={`p-3 rounded-none ${stagnanCount > 0 ? 'bg-amber-50 text-amber-600' : 'bg-pixel-green/10 text-pixel-green'}`}>
       <TrendingDown className="w-6 h-6" />
      </div>
     </CardContent>
    </Card>
   </div>

   {/* Visual Chart */}
   <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
    <CardHeader className="p-6 pb-0">
     <CardTitle className="font-pixel text-[10px] pixel-text-shadow leading-loose text-pixel-white">
      {activeTab === 'coachSessions' ? 'Sesi Latihan per Pelatih' :
       activeTab === 'activity' ? 'Tren Keaktifan Sesi per Ekskul (6 Bulan Terakhir)' :
       'Perbandingan Nilai & Absensi Antar Ekskul'}
     </CardTitle>
     <CardDescription>
      {activeTab === 'coachSessions' ? 'Grafik jumlah total sesi latihan yang telah dilaksanakan oleh masing-masing pelatih' :
       activeTab === 'activity' ? 'Grafik tren jumlah sesi per ekskul selama 6 bulan terakhir' :
       'Grafik perbandingan rata-rata nilai akademik dan persentase kehadiran siswa per cabang ekskul'}
     </CardDescription>
    </CardHeader>
    <CardContent className="p-6">
     <div className="w-full h-[300px]">
      {activeTab === 'coachSessions' ? (
       coachChartData.length === 0 ? (
        <div className="h-full flex items-center justify-center text-pixel-lavender text-sm">Belum ada data sesi pelatih.</div>
       ) : (
        <ResponsiveContainer width="100%" height="100%">
         <BarChart data={coachChartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
          <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
          <RechartsTooltip />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
          <Bar dataKey="Jumlah Sesi" fill="#6366f1" radius={[4,4,0,0]} />
         </BarChart>
        </ResponsiveContainer>
       )
      ) : activeTab === 'activity' ? (
       ekskulActivityTrend.length === 0 ? (
        <div className="h-full flex items-center justify-center text-pixel-lavender text-sm">Belum ada data tren sesi.</div>
       ) : (
        <ResponsiveContainer width="100%" height="100%">
         <LineChart data={ekskulActivityTrend} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="monthLabel" tick={{ fill: '#64748b', fontSize: 10 }} />
          <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
          <RechartsTooltip />
          <Legend wrapperStyle={{ fontSize: 11, paddingTop: 10 }} />
          {extracurriculars.slice(0,6).map((e, i) => (
           <Line key={e.id} type="monotone" dataKey={e.name}
            stroke={['#6366f1','#06b6d4','#10b981','#f59e0b','#ef4444','#8b5cf6'][i]}
            strokeWidth={2} dot={{ r: 3 }} />
          ))}
         </LineChart>
        </ResponsiveContainer>
       )
      ) : (
       chartData.length === 0 ? (
        <div className="h-full flex items-center justify-center text-pixel-lavender text-sm">Belum ada data visualisasi yang cukup.</div>
       ) : (
        <ResponsiveContainer width="100%" height="100%">
         <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
          <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} />
          <RechartsTooltip />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
          <Bar dataKey="Rata-rata Nilai" fill="#6366f1" radius={[4,4,0,0]} />
          <Bar dataKey="Persentase Absensi" fill="#06b6d4" radius={[4,4,0,0]} />
         </BarChart>
        </ResponsiveContainer>
       )
      )}
     </div>
    </CardContent>
   </Card>

   {/* Tabs */}
   <div className="space-y-6">
    <div className="flex border-b border-pixel-gray gap-0 overflow-x-auto pb-px scrollbar-none">
     {tabs.map(tab => (
      <button
       key={tab.id}
       onClick={() => resetFilters(tab.id)}
       className={`px-4 pb-3 font-retro text-base border-b-2 whitespace-nowrap transition-colors ${
        activeTab === tab.id ? 'border-indigo-600 text-pixel-blue' : 'border-transparent text-pixel-lavender hover:text-pixel-white'
       } ${tab.id === 'warnings' && teguranCount > 0 ? 'text-pixel-red!' : ''}`}
      >
       {tab.label}
      </button>
     ))}
    </div>

    {/* Filter Bar */}
    <div className="bg-pixel-navy border border-pixel-gray/30 rounded-none p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
     <div className="flex flex-wrap items-center gap-3 flex-1">
      <div className="relative flex-1 min-w-[200px] max-w-sm">
       <Search className="w-4 h-4 text-pixel-lavender absolute left-3 top-3" />
       <input
        type="text"
        placeholder={
         activeTab === 'overview' ? "Cari ekskul atau pelatih..." :
         activeTab === 'fillTracking' ? "Cari ekskul atau pelatih..." :
         activeTab === 'grades' && gradeViewMode === 'tracking' ? "Cari ekskul, pelatih, atau siswa..." :
         activeTab === 'grades' ? "Cari nama siswa, NIS, ekskul, atau pelatih..." :
         activeTab === 'coachSessions' ? "Cari pelatih, ekskul atau materi..." :
         activeTab === 'activity' ? "Cari nama ekskul..." :
         activeTab === 'coachEvaluations' ? "Cari pelatih, ekskul, siswa, atau saran..." :
         "Cari nama siswa atau NIS..."
        }
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        className="w-full text-sm pl-9 pr-4 py-2 bg-pixel-panel border border-pixel-gray rounded-none focus:outline-none focus:ring-2 focus:ring-indigo-300"
       />
      </div>

      {activeTab === 'coachEvaluations' && (
       <>
        <select value={selectedCoach} onChange={e => setSelectedCoach(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Pelatih</option>
         {coaches.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
        </select>
        <select value={selectedEkskul} onChange={e => setSelectedEkskul(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Ekskul</option>
         {extracurriculars.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Kelas</option>
         {classList.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={selectedSemester} onChange={e => setSelectedSemester(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Semester</option>
         {semesters.map(s => <option key={s} value={s}>Semester {s}</option>)}
        </select>
        <select value={selectedAcademicYear} onChange={e => setSelectedAcademicYear(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Tahun Ajaran</option>
         {academicYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
       </>
      )}

      {activeTab === 'fillTracking' && (
       <>
        <div className="flex items-center gap-2">
         <span className="text-xs text-pixel-lavender">Mulai:</span>
         <input type="date" value={trackingStartDate} onChange={e => setTrackingStartDate(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300" />
        </div>
        <div className="flex items-center gap-2">
         <span className="text-xs text-pixel-lavender">Selesai:</span>
         <input type="date" value={trackingEndDate} onChange={e => setTrackingEndDate(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300" />
        </div>
       </>
      )}

      {(activeTab === 'attendance' || activeTab === 'grades') && (
       <>
        {activeTab === 'grades' && (
         <select value={selectedCoach} onChange={e => setSelectedCoach(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
          <option value="">Semua Pelatih</option>
          {coaches.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
         </select>
        )}
        <select value={selectedEkskul} onChange={e => setSelectedEkskul(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Ekskul</option>
         {extracurriculars.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Kelas</option>
         {classList.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={selectedSemester} onChange={e => setSelectedSemester(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Semester</option>
         {semesters.map(s => <option key={s} value={s}>Semester {s}</option>)}
        </select>
        <select value={selectedAcademicYear} onChange={e => setSelectedAcademicYear(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Tahun Ajaran</option>
         {academicYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
       </>
      )}

      {activeTab === 'coachSessions' && (
       <>
        <select value={selectedCoach} onChange={e => setSelectedCoach(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Pelatih</option>
         {coaches.map(c => <option key={c.id} value={c.id}>{c.full_name}</option>)}
        </select>
        <select value={selectedEkskul} onChange={e => setSelectedEkskul(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Ekskul</option>
         {extracurriculars.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Periode</option>
         {availablePeriods.map(p => <option key={p} value={p}>{formatPeriodShortIndo(p)}</option>)}
        </select>
       </>
      )}

      {activeTab === 'warnings' && (
       <>
        <select value={selectedEkskul} onChange={e => setSelectedEkskul(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Ekskul</option>
         {extracurriculars.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Kelas</option>
         {classList.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={selectedSemester} onChange={e => setSelectedSemester(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Semester</option>
         {semesters.map(s => <option key={s} value={s}>Semester {s}</option>)}
        </select>
        <select value={selectedAcademicYear} onChange={e => setSelectedAcademicYear(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Tahun Ajaran</option>
         {academicYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={warningTypeFilter} onChange={e => setWarningTypeFilter(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Wajib & Pilihan</option>
         <option value="wajib">Ekskul Wajib</option>
         <option value="pilihan">Ekskul Pilihan</option>
        </select>
        <select value={warningLevelFilter} onChange={e => setWarningLevelFilter(e.target.value)} className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300">
         <option value="">Semua Level</option>
         <option value="TEGURAN">Teguran</option>
         <option value="PERINGATAN">Peringatan</option>
        </select>
       </>
      )}

      {hasActiveFilters && (
       <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleResetFilters}
        className="h-9 px-3 text-pixel-red border border-pixel-red/40 hover:bg-pixel-red/10 flex items-center gap-1.5 font-retro text-sm shrink-0"
        title="Reset semua filter ke kondisi awal"
       >
        <X className="w-3.5 h-3.5" />
        <span>Reset Filter</span>
       </Button>
      )}
     </div>

     {/* Export Buttons */}
     <div className="flex gap-2 shrink-0 flex-wrap">
      <Button
       onClick={fetchData}
       disabled={loading}
       variant="outline"
       className="border-pixel-gray text-pixel-lavender hover:bg-pixel-navy/50 flex items-center gap-2"
       title="Segarkan data terbaru dari database"
      >
       <RefreshCw className={loading ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
       <span className="hidden sm:inline">Segarkan</span>
      </Button>
      {activeTab === 'attendance' && (
       <Button
        onClick={() => exportAttendanceToPDF(attendanceReportRows, {
          ekskul: selectedEkskul ? extracurriculars.find(e => e.id === selectedEkskul)?.name : '',
          semester: selectedSemester,
          year: selectedAcademicYear,
        })}
        disabled={attendanceReportRows.length === 0}
        variant="outline"
        className="border-cyan-300 text-cyan-400 hover:bg-cyan-500/10 flex items-center gap-2"
       >
        <Download className="w-4 h-4" />
        PDF Absensi
       </Button>
      )}
      {activeTab === 'warnings' && (
       <Button
        onClick={() => exportWarningsToPDF(warningRows, {
          semester: selectedSemester,
          year: selectedAcademicYear,
        })}
        disabled={warningRows.length === 0}
        variant="outline"
        className="border-rose-300 text-pixel-red hover:bg-pixel-red/10 flex items-center gap-2"
       >
        <Download className="w-4 h-4" />
        PDF Siswa Bermasalah
       </Button>
      )}
      {activeTab === 'coachSessions' && (
       <Button
        onClick={exportCoachSessionsFrequencyToPDF}
        disabled={coachSessionReportRows.length === 0}
        variant="outline"
        className="border-orange-300 text-pixel-peach hover:bg-pixel-peach/10 flex items-center gap-2"
       >
        <Download className="w-4 h-4" />
        PDF Frekuensi
       </Button>
      )}
      {activeTab === 'grades' && (
       <Button
        type="button"
        onClick={() => setAuditLogsOpen(true)}
        className="bg-pixel-navy border-2 border-pixel-peach text-pixel-peach hover:bg-pixel-peach/10 shadow-pixel-sm flex items-center gap-2 w-full md:w-auto"
       >
        <ShieldAlert className="w-4 h-4" />
        Log Audit Nilai
       </Button>
      )}
      <Button
       onClick={
        activeTab === 'overview' ? exportEkskulToExcel :
        activeTab === 'fillTracking' ? exportTrackingToExcel :
        activeTab === 'attendance' ? exportAttendanceToExcel :
        activeTab === 'grades' ? exportGradesToExcel :
        activeTab === 'coachSessions' ? exportCoachSessionsToExcel :
        activeTab === 'warnings' ? exportWarningsToExcel :
        activeTab === 'coachEvaluations' ? exportEvaluationsToExcel :
        exportActivityToExcel
       }
       disabled={
        (activeTab === 'overview' && filteredEkskulSummaries.length === 0) ||
        (activeTab === 'fillTracking' && fillTrackingRows.length === 0) ||
        (activeTab === 'attendance' && attendanceReportRows.length === 0) ||
        (activeTab === 'grades' && (
          gradeViewMode === 'tracking' ? gradeTrackingRows.length === 0 :
          displayedGradeReportRows.length === 0
        )) ||
        (activeTab === 'coachSessions' && coachSessionReportRows.length === 0) ||
        (activeTab === 'warnings' && warningRows.length === 0) ||
        (activeTab === 'activity' && ekskulActivityRanking.length === 0) ||
        (activeTab === 'coachEvaluations' && (evalViewMode === 'pending' ? pendingCoachEvaluations.length === 0 : filteredCoachEvaluations.length === 0))
       }
       className="bg-indigo-600 hover:bg-indigo-700 text-pixel-white shadow-pixel-sm flex items-center gap-2 w-full md:w-auto"
      >
       <Download className="w-4 h-4" />
       Ekspor Excel
      </Button>
     </div>
    </div>

    {/* Bar Status Hasil & Counter Data */}
    <div className="flex items-center justify-between text-xs text-pixel-lavender font-retro px-1 py-1">
      <div>
        Menampilkan{' '}
        <span className="font-mono font-bold text-pixel-peach">
          {activeTab === 'overview' ? filteredEkskulSummaries.length :
           activeTab === 'fillTracking' ? fillTrackingRows.length :
           activeTab === 'attendance' ? attendanceReportRows.length :
           activeTab === 'grades' ? (
            gradeViewMode === 'tracking' ? gradeTrackingRows.length :
            displayedGradeReportRows.length
           ) :
           activeTab === 'coachSessions' ? coachSessionReportRows.length :
           activeTab === 'warnings' ? warningRows.length :
           activeTab === 'activity' ? ekskulActivityRanking.length :
           activeTab === 'coachEvaluations' ? (evalViewMode === 'pending' ? pendingCoachEvaluations.length : filteredCoachEvaluations.length) :
           0}
        </span>{' '}
        baris data {hasActiveFilters && <span className="text-pixel-yellow font-bold">(Terfilter)</span>}
      </div>
      {hasActiveFilters && (
        <button
          type="button"
          onClick={handleResetFilters}
          className="text-pixel-red hover:underline text-[11px] font-retro flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3 h-3" /> Bersihkan Filter
        </button>
      )}
    </div>

    {/* ═══ TAB: Ringkasan Ekskul ═══════════════════════════════════════════ */}
    {activeTab === 'overview' && (
     <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
      <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
       <table className="w-full text-left border-collapse text-sm">
        <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
         <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
          <th className="p-4 pl-6">Ekstrakurikuler</th>
          <th className="p-4">Jenis</th>
          <th className="p-4">Pelatih</th>
          <th className="p-4">Jadwal</th>
          <th className="p-4 text-center">Siswa Aktif</th>
          <th className="p-4 text-center">Sesi</th>
          <th className="p-4 text-center">Absensi</th>
          <th className="p-4 text-center">Nilai</th>
          <th className="p-4 text-center pr-6">Status</th>
         </tr>
        </thead>
        <tbody className="divide-y-2 divide-pixel-gray/30">
         {filteredEkskulSummaries.length === 0 ? (
          <tr><td colSpan="9" className="p-8 text-center text-pixel-lavender">Tidak ada ekskul yang cocok.</td></tr>
         ) : filteredEkskulSummaries.map(e => (
          <tr key={e.id} className="hover:bg-pixel-navy/30">
           <td className="p-4 pl-6 font-semibold text-pixel-white">{e.name}</td>
           <td className="p-4">
            {e.isMandatory ? (
             <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-xs font-bold bg-indigo-900/30 text-indigo-300 border border-indigo-500/30">
              WAJIB {e.mandatoryClass ? `Kls ${e.mandatoryClass}` : ''}
             </span>
            ) : (
             <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-xs font-bold bg-pixel-panel text-pixel-lavender border border-pixel-gray/30">
              Pilihan
             </span>
            )}
           </td>
           <td className="p-4 text-pixel-peach text-sm">{e.coachName}</td>
           <td className="p-4 text-pixel-lavender text-sm">{e.schedule}</td>
           <td className="p-4 text-center font-semibold text-pixel-peach">{e.activeSiswa}</td>
           <td className="p-4 text-center text-pixel-lavender">{e.sessionsCount}</td>
           <td className="p-4 text-center">
            <span className={`inline-block px-2.5 py-0.5 rounded-none font-bold text-xs ${
             e.attendanceRate >= 80 ? 'bg-pixel-green/10 text-pixel-green' :
             e.attendanceRate >= 60 ? 'bg-amber-50 text-pixel-orange' : 'bg-pixel-red/10 text-pixel-red'
            }`}>{e.attendanceRate}%</span>
           </td>
           <td className="p-4 text-center font-bold text-pixel-blue">{e.avgGrade || '-'}</td>
           <td className="p-4 text-center pr-6">
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none text-2xs font-bold uppercase ${
             e.isActive ? 'bg-pixel-green/10 text-pixel-green' : 'bg-slate-100 text-pixel-lavender'
            }`}>{e.isActive ? 'Aktif' : 'Non-aktif'}</span>
           </td>
          </tr>
         ))}
        </tbody>
       </table>
      </div>
     </div>
    )}

     {/* ═══ TAB: Tracking Pengisian Sesi & Absensi ═══════════════════════════ */}
     {activeTab === 'fillTracking' && (
      <div className="space-y-6">
       {/* Stats Cards */}
       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Total Ekskul Aktif</p>
           <h3 className="text-2xl font-extrabold text-pixel-white">{trackingStats.total}</h3>
          </div>
          <div className="p-2.5 bg-pixel-navy rounded-none text-pixel-blue">
           <Users className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>

        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Belum Buat Sesi</p>
           <h3 className="text-2xl font-extrabold text-pixel-red">{trackingStats.noSession}</h3>
          </div>
          <div className="p-2.5 bg-pixel-red/10 rounded-none text-pixel-red">
           <X className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>

        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Absensi Belum Diisi</p>
           <h3 className="text-2xl font-extrabold text-pixel-orange">{trackingStats.unfilledAttendance}</h3>
          </div>
          <div className="p-2.5 bg-amber-950/20 rounded-none text-pixel-orange">
           <AlertCircle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>

        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Lengkap</p>
           <h3 className="text-2xl font-extrabold text-pixel-green">{trackingStats.completed}</h3>
          </div>
          <div className="p-2.5 bg-pixel-green/10 rounded-none text-pixel-green">
           <CheckCircle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
       </div>

       {/* Broadcast WhatsApp & Actions */}
       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-pixel-navy/50 p-4 border border-pixel-gray/30">
        <div className="space-y-1">
         <h4 className="font-bold text-sm text-pixel-white">Laporan Pengingat Mingguan</h4>
         <p className="text-xs text-pixel-lavender">Salin format laporan pengingat untuk seluruh pelatih yang belum melengkapi data.</p>
        </div>
        <Button onClick={copyAllToWhatsApp} className="bg-pixel-green hover:bg-pixel-green/90 text-pixel-navy font-bold shadow-pixel-sm flex items-center gap-2">
         <ClipboardCheck className="w-4 h-4" />
         Salin Laporan WA (Semua)
        </Button>
       </div>

       {/* Table */}
       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
            <th className="p-4 pl-6">Ekstrakurikuler</th>
            <th className="p-4">Pelatih</th>
            <th className="p-4 text-center">Jumlah Sesi</th>
            <th className="p-4">Detail Sesi di Periode Ini</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 text-center pr-6">Aksi</th>
           </tr>
          </thead>
          <tbody className="divide-y-2 divide-pixel-gray/30">
           {fillTrackingRows.length === 0 ? (
            <tr><td colSpan="6" className="p-8 text-center text-pixel-lavender">Tidak ada ekskul yang cocok.</td></tr>
           ) : fillTrackingRows.map(r => (
            <tr key={r.id} className="hover:bg-pixel-navy/30">
             <td className="p-4 pl-6 font-semibold text-pixel-white">{r.name}</td>
             <td className="p-4 text-pixel-peach text-sm">{r.coachName}</td>
             <td className="p-4 text-center font-bold text-pixel-white">{r.sessionsCount}</td>
             <td className="p-4 text-sm text-pixel-lavender">
              {r.sessionsCount === 0 ? (
               <span className="italic text-pixel-lavender/60">Tidak ada pertemuan</span>
              ) : (
               <div className="space-y-1">
                {r.sessionDetails.map((s, idx) => (
                 <div key={s.id || idx} className="flex items-center gap-2">
                  <span className="text-[10px] font-mono bg-pixel-navy px-1.5 py-0.5 text-pixel-peach">{formatDateIndo(s.date)}</span>
                  <span className="text-pixel-white text-xs truncate max-w-[200px]" title={s.topic}>{s.topic}</span>
                  <span className={`inline-block w-2 h-2 rounded-full ${s.isFilled ? 'bg-pixel-green' : 'bg-pixel-red animate-pulse'}`} title={s.isFilled ? 'Absensi lengkap' : 'Absensi belum diisi'} />
                 </div>
                ))}
               </div>
              )}
             </td>
             <td className="p-4 text-center">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none text-[10px] font-bold uppercase ${
               r.status === 'no_session' ? 'bg-pixel-red/10 text-pixel-red border border-pixel-red/30' :
               r.status === 'unfilled_attendance' ? 'bg-amber-900/30 text-pixel-orange border border-pixel-orange/30' :
               'bg-pixel-green/10 text-pixel-green border border-pixel-green/30'
              }`}>
               {r.status === 'no_session' ? 'Belum Buat Sesi' :
                r.status === 'unfilled_attendance' ? 'Belum Absen' : 'Lengkap'}
              </span>
             </td>
             <td className="p-4 text-center pr-6 text-2xs">
              {r.status !== 'completed' ? (
               <Button size="xs" variant="outline" onClick={() => copySingleToWhatsApp(r)} className="border-pixel-gray hover:bg-pixel-navy/50 text-pixel-peach text-2xs">
                Salin Pengingat
               </Button>
              ) : (
               <span className="text-pixel-green font-semibold">✓ Selesai</span>
              )}
             </td>
            </tr>
           ))}
          </tbody>
         </table>
        </div>
       </div>
      </div>
     )}

    {/* ═══ TAB: Absensi per Sesi ════════════════════════════════════════════ */}
     {activeTab === 'sessionAttendance' && (
      <div className="space-y-6">
       {/* Ekskul & Session Selectors */}
       <div className="bg-pixel-navy border border-pixel-gray/30 rounded-none p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
        <div className="flex flex-col gap-1">
         <label className="text-xs text-pixel-lavender font-semibold uppercase tracking-wider">Ekstrakurikuler</label>
         <select
          value={sessionEkskulId}
          onChange={e => setSessionEkskulId(e.target.value)}
          className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300 min-w-[200px]"
         >
          <option value="">Pilih Ekskul</option>
          {activeEkskuls.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
         </select>
        </div>
        <div className="flex flex-col gap-1">
         <label className="text-xs text-pixel-lavender font-semibold uppercase tracking-wider">Sesi Pertemuan</label>
         <select
          value={selectedSessionId}
          onChange={e => setSelectedSessionId(e.target.value)}
          disabled={availableEkskulSessions.length === 0}
          className="text-sm border border-pixel-gray rounded-none px-3 py-2 bg-pixel-panel text-pixel-peach focus:outline-none focus:ring-2 focus:ring-indigo-300 min-w-[260px]"
         >
          <option value="">Pilih Sesi</option>
          {availableEkskulSessions.map(s => (
           <option key={s.id} value={s.id}>
            {dateCounts[s.session_date] > 1 ? '⚠️ [GANDA] ' : ''}
            {formatDateIndo(s.session_date)}{s.topic ? ` — ${s.topic}` : ''}
           </option>
          ))}
         </select>
        </div>
       </div>

       {!currentSelectedSession ? (
        <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none p-12 text-center text-pixel-lavender space-y-2">
         <Calendar className="w-10 h-10 mx-auto text-pixel-lavender/40" />
         <p className="text-sm">Pilih ekskul dan sesi untuk melihat data absensi.</p>
        </div>
       ) : (
        <>
         {/* Session Summary Cards */}
         <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden col-span-2">
           <CardContent className="p-4">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider mb-1">📅 Tanggal</p>
            <div className="flex items-center gap-1.5 flex-wrap">
             <p className="font-bold text-pixel-white text-sm">{formatDateIndo(currentSelectedSession.session_date)}</p>
             {dateCounts[currentSelectedSession.session_date] > 1 && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-none bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-mono font-bold">
               ⚠️ Ganda
              </span>
             )}
            </div>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden col-span-2">
           <CardContent className="p-4">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider mb-1">🧑‍🏫 Pelatih</p>
            <p className="font-bold text-pixel-peach text-sm">{currentSessionCoachName}</p>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden col-span-2">
           <CardContent className="p-4">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider mb-1">📝 Topik</p>
            <p className="font-bold text-pixel-white text-sm">{currentSelectedSession.topic || '-'}</p>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-emerald-950/20 border-emerald-500/20 overflow-hidden">
           <CardContent className="p-4 text-center">
            <p className="font-retro text-[10px] text-emerald-400 uppercase tracking-wider mb-1">Hadir</p>
            <p className="font-extrabold text-emerald-400 text-2xl">{sessionStats.hadir}</p>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-amber-950/10 border-amber-500/20 overflow-hidden">
           <CardContent className="p-4 text-center">
            <p className="font-retro text-[10px] text-amber-400 uppercase tracking-wider mb-1">Izin</p>
            <p className="font-extrabold text-amber-400 text-2xl">{sessionStats.izin}</p>
           </CardContent>
          </Card>
          <Card className={`border-pixel-gray/30 shadow-pixel-sm overflow-hidden ${sessionStats.alpha > 0 ? 'bg-rose-950/20 border-rose-500/30' : 'bg-pixel-panel'}`}>
           <CardContent className="p-4 text-center">
            <p className={`font-retro text-[10px] uppercase tracking-wider mb-1 ${sessionStats.alpha > 0 ? 'text-rose-400' : 'text-pixel-lavender'}`}>Alpa</p>
            <p className={`font-extrabold text-2xl ${sessionStats.alpha > 0 ? 'text-rose-400' : 'text-pixel-lavender'}`}>{sessionStats.alpha}</p>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
           <CardContent className="p-4 text-center">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider mb-1">Total</p>
            <p className="font-extrabold text-pixel-white text-2xl">{sessionStats.total}</p>
           </CardContent>
          </Card>
          <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
           <CardContent className="p-4 text-center">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider mb-1">% Hadir</p>
            <p className={`font-extrabold text-2xl ${sessionStats.pct >= 80 ? 'text-emerald-400' : sessionStats.pct >= 60 ? 'text-amber-400' : 'text-rose-400'}`}>{sessionStats.pct}%</p>
           </CardContent>
          </Card>
         </div>

         {/* Notes */}
         {currentSelectedSession.notes && (
          <div className="bg-pixel-navy border border-pixel-gray/30 rounded-none p-4">
           <p className="text-xs text-pixel-lavender font-semibold uppercase tracking-wider mb-1">📋 Catatan Sesi</p>
           <p className="text-sm text-pixel-white whitespace-pre-line">{currentSelectedSession.notes}</p>
          </div>
         )}

         {/* Action Buttons */}
         <div className="flex flex-wrap gap-2">
          <Button
           onClick={handleCopySessionWAReport}
           disabled={!currentSelectedSession}
           variant="outline"
           className="border-indigo-400 text-indigo-300 hover:bg-indigo-500/10 flex items-center gap-2"
          >
           📋 Salin Laporan WA (BK &amp; Kepsek)
          </Button>
          <Button
           onClick={handleExportSessionPDF}
           disabled={!currentSelectedSession || sessionStats.total === 0}
           variant="outline"
           className="border-cyan-400 text-cyan-300 hover:bg-cyan-500/10 flex items-center gap-2"
          >
           <Download className="w-4 h-4" /> Unduh PDF Sesi
          </Button>
          <Button
           onClick={handleExportSessionExcel}
           disabled={!currentSelectedSession || sessionStats.total === 0}
           className="bg-emerald-700 hover:bg-emerald-800 text-pixel-white shadow-pixel-sm flex items-center gap-2"
          >
           <Download className="w-4 h-4" /> Unduh Excel Sesi
          </Button>
          <Button
           variant="destructive"
           size="sm"
           onClick={() => setSessionDeleteConfirmOpen(true)}
           className="bg-pixel-red hover:bg-rose-700 text-pixel-white gap-2 text-xs font-semibold rounded-none sm:ml-auto"
          >
           <Trash2 className="w-3.5 h-3.5" />
           Hapus Sesi Ini
          </Button>
         </div>

         {/* Filter Pill + Search */}
         <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <div className="flex gap-1 flex-wrap">
           {[
            { key: 'all', label: 'Semua' },
            { key: 'alpha', label: '⚠️ Alpa' },
            { key: 'izin', label: 'Izin' },
            { key: 'hadir', label: 'Hadir' }
           ].map(pill => (
            <button
             key={pill.key}
             onClick={() => setSessionStatusFilter(pill.key)}
             className={`px-3 py-1.5 text-xs font-semibold rounded-none border transition-colors ${
              sessionStatusFilter === pill.key
               ? 'bg-indigo-600 border-indigo-500 text-white'
               : 'bg-pixel-panel border-pixel-gray/30 text-pixel-lavender hover:text-pixel-white'
             }`}
            >
             {pill.label}
             {pill.key !== 'all' && (
              <span className="ml-1 opacity-70">
               ({pill.key === 'alpha' ? sessionStats.alpha : pill.key === 'izin' ? sessionStats.izin : sessionStats.hadir})
              </span>
             )}
            </button>
           ))}
          </div>
          <div className="relative flex-1 min-w-[200px] max-w-sm">
           <Search className="w-4 h-4 text-pixel-lavender absolute left-3 top-3" />
           <input
            type="text"
            placeholder="Cari nama, NIS, atau kelas..."
            value={sessionSearch}
            onChange={e => setSessionSearch(e.target.value)}
            className="w-full text-sm pl-9 pr-4 py-2 bg-pixel-panel border border-pixel-gray rounded-none focus:outline-none focus:ring-2 focus:ring-indigo-300"
           />
          </div>
         </div>

         {/* Student Table */}
         <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
          <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
           <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
             <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
              <th className="p-4 pl-6">Nama Siswa</th>
              <th className="p-4">NIS</th>
              <th className="p-4 text-center">Kelas</th>
              <th className="p-4 text-center">Status</th>
              <th className="p-4 pr-6">Konteks Risiko</th>
             </tr>
            </thead>
            <tbody className="divide-y divide-pixel-gray/20">
             {filteredSessionStudentRows.length === 0 ? (
              <tr>
               <td colSpan="5" className="p-10 text-center text-pixel-lavender">
                {sessionStats.total === 0 ? 'Belum ada data absensi untuk sesi ini.' : 'Tidak ada siswa yang cocok dengan filter.'}
               </td>
              </tr>
             ) : filteredSessionStudentRows.map((r, i) => (
              <tr key={r.studentId || i} className={`hover:bg-pixel-navy/30 ${r.status === 'alpha' ? 'bg-rose-950/10 border-l-2 border-l-rose-500' : ''}`}>
               <td className="p-4 pl-6 font-semibold text-pixel-white">{r.studentName}</td>
               <td className="p-4 font-mono text-xs text-pixel-lavender">{r.nis}</td>
               <td className="p-4 text-center text-pixel-peach font-semibold">{r.class}</td>
               <td className="p-4 text-center">
                {r.status === 'alpha' ? (
                 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/30">
                  Alpa
                 </span>
                ) : r.status === 'izin' ? (
                 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-xs font-bold bg-amber-500/10 text-amber-400">
                  Izin
                 </span>
                ) : (
                 <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-xs font-bold bg-emerald-500/10 text-emerald-400">
                  Hadir
                 </span>
                )}
               </td>
               <td className="p-4 pr-6 text-xs text-pixel-lavender">
                {r.consecutiveAlpha >= 2 && (
                 <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-950/30 border border-rose-500/30 text-rose-400 font-semibold rounded-none mr-2">
                  ⚠️ {r.consecutiveAlpha}x Alpa berturut-turut
                 </span>
                )}
                {r.actionRecommendation && r.status === 'alpha' && (
                 <span className="text-pixel-lavender">{r.actionRecommendation}</span>
                )}
                {!r.consecutiveAlpha && !r.actionRecommendation && '-'}
               </td>
              </tr>
             ))}
            </tbody>
           </table>
          </div>
         </div>
        </>
       )}

       {/* Modal Konfirmasi Hapus Sesi */}
       {sessionDeleteConfirmOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
         <div className="bg-pixel-panel border-2 border-pixel-red p-6 max-w-md w-full shadow-pixel-lg space-y-4">
          <div className="flex items-center gap-3 text-pixel-red font-bold text-base">
           <ShieldAlert className="w-6 h-6 flex-shrink-0" />
           Konfirmasi Hapus Sesi
          </div>
          <p className="text-xs text-pixel-lavender leading-relaxed">
           Apakah Anda yakin ingin menghapus sesi tanggal <strong className="text-pixel-white">{formatDateIndo(currentSelectedSession?.session_date)}</strong> ({currentSelectedSession?.topic || 'Tanpa Materi'})?
          </p>
          <p className="text-2xs text-pixel-peach bg-pixel-navy p-3 border border-pixel-gray/30">
           ⚠️ <strong>Perhatian:</strong> Seluruh {sessionStats.total} data absensi siswa yang tercatat pada sesi ini akan otomatis terhapus secara permanen.
          </p>
          <div className="flex justify-end gap-2 pt-2">
           <Button
            type="button"
            variant="outline"
            disabled={isDeletingSession}
            onClick={() => setSessionDeleteConfirmOpen(false)}
           >
            Batal
           </Button>
           <Button
            type="button"
            variant="destructive"
            disabled={isDeletingSession}
            onClick={() => handleAdminDeleteSession(currentSelectedSession?.id)}
            className="bg-pixel-red hover:bg-rose-700 text-pixel-white gap-1.5"
           >
            {isDeletingSession ? 'Menghapus...' : 'Ya, Hapus Sesi'}
           </Button>
          </div>
         </div>
        </div>
       )}
      </div>
     )}

    {/* ═══ TAB: Siswa Bermasalah (BK & Kesiswaan) ═══════════════════════════════ */}
     {activeTab === 'warnings' && (
      <div className="space-y-4">
       {/* Summary Cards */}
       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Total Kasus</p>
           <h3 className="text-2xl font-extrabold text-pixel-white">{warningCount}</h3>
           <p className="text-[10px] text-pixel-lavender">Siswa bermasalah terdeteksi</p>
          </div>
          <div className="p-2.5 bg-pixel-red/10 rounded-none text-pixel-red">
           <ShieldAlert className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">🔴 Teguran Keras / SP (BK)</p>
           <h3 className="text-2xl font-extrabold text-pixel-red">{teguranCount}</h3>
           <p className="text-[10px] text-pixel-lavender">Perlu panggilan BK & orang tua</p>
          </div>
          <div className="p-2.5 bg-rose-950/30 rounded-none text-rose-400">
           <AlertCircle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">🟡 Peringatan (Wali Kelas)</p>
           <h3 className="text-2xl font-extrabold text-pixel-orange">{peringatanCount}</h3>
           <p className="text-[10px] text-pixel-lavender">Perlu pembinaan wali kelas</p>
          </div>
          <div className="p-2.5 bg-amber-950/20 rounded-none text-amber-400">
           <AlertTriangle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Rata-rata Kehadiran</p>
           <h3 className="text-2xl font-extrabold text-cyan-400">{warningRows.length > 0 ? Math.round(warningRows.reduce((a, r) => a + r.percentage, 0) / warningRows.length) : 0}%</h3>
           <p className="text-[10px] text-pixel-lavender">Dari siswa bermasalah</p>
          </div>
          <div className="p-2.5 bg-cyan-950/20 rounded-none text-cyan-400">
           <Activity className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
       </div>

       {/* Legend */}
       <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-rose-950/30 border border-rose-500/30 rounded-none text-xs text-pixel-red font-semibold">
         <ShieldAlert className="w-3.5 h-3.5" />
         TEGURAN = Ekskul wajib: alpha ≥3 atau kehadiran &lt;70% | Pilihan: alpha ≥5 berturut atau kehadiran &lt;55%
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-900/20 border border-amber-500/30 rounded-none text-xs text-pixel-orange font-semibold">
         <AlertTriangle className="w-3.5 h-3.5" />
         PERINGATAN = Ekskul wajib: alpha ≥1 atau kehadiran &lt;80% | Pilihan: alpha ≥3 berturut atau kehadiran &lt;70%
        </div>
       </div>

       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
            <th className="p-4 pl-6">Nama Siswa & NIS</th>
            <th className="p-4 text-center">Kelas</th>
            <th className="p-4">Ekstrakurikuler</th>
            <th className="p-4 text-center">Jenis</th>
            <th className="p-4 text-center">Sesi</th>
            <th className="p-4 text-center">H / I / A</th>
            <th className="p-4 text-center">Streak Alpa</th>
            <th className="p-4 text-center">% Hadir</th>
            <th className="p-4 text-center">Level Sanksi</th>
            <th className="p-4">Alasan Masalah</th>
            <th className="p-4 pr-6">Rekomendasi Tindak Lanjut</th>
           </tr>
          </thead>
          <tbody className="divide-y divide-pixel-gray/20">
           {warningRows.length === 0 ? (
            <tr>
             <td colSpan="11" className="p-12 text-center space-y-2">
              <CheckCircle className="w-10 h-10 text-pixel-green mx-auto" />
              <p className="text-pixel-lavender">Tidak ada siswa bermasalah dengan filter yang dipilih. 🎉</p>
             </td>
            </tr>
           ) : warningRows.map((r, i) => (
            <tr key={i} className={`hover:bg-pixel-navy/30 ${
             r.warningLevel === 'TEGURAN' ? 'bg-rose-950/10 border-l-2 border-l-rose-500' :
             'bg-amber-950/5 border-l-2 border-l-amber-500'
            }`}>
             <td className="p-4 pl-6">
              <p className="font-semibold text-pixel-white">{r.studentName}</p>
              <p className="text-xs font-mono text-pixel-lavender">{r.nis}</p>
             </td>
             <td className="p-4 text-center text-pixel-peach font-semibold">{r.class}</td>
             <td className="p-4 text-pixel-peach font-medium">{r.ekskulName}</td>
             <td className="p-4 text-center">
              {r.isMandatory ? (
               <span className="px-2 py-0.5 text-xs font-bold bg-indigo-900/30 text-indigo-300 border border-indigo-500/30">WAJIB</span>
              ) : (
               <span className="px-2 py-0.5 text-xs text-pixel-lavender border border-pixel-gray/30">Pilihan</span>
              )}
             </td>
             <td className="p-4 text-center font-mono text-pixel-lavender text-xs">{r.total}</td>
             <td className="p-4 text-center">
              <span className="font-mono text-xs">
               <span className="text-pixel-green font-bold">{r.hadir}</span>
               <span className="text-pixel-lavender"> / </span>
               <span className="text-pixel-orange">{r.izin}</span>
               <span className="text-pixel-lavender"> / </span>
               <span className="text-pixel-red font-bold">{r.alpha}</span>
              </span>
             </td>
             <td className="p-4 text-center">
              <span className={`inline-flex items-center gap-1 font-mono font-bold text-sm px-2 py-0.5 rounded-none ${
               r.consecutiveAlpha >= 3 ? 'text-pixel-red bg-rose-950/30 border border-rose-500/30' :
               r.consecutiveAlpha >= 1 ? 'text-pixel-orange bg-amber-950/20' : 'text-pixel-lavender'
              }`}>
               {r.consecutiveAlpha}× berturut
              </span>
             </td>
             <td className="p-4 text-center">
              <div className="flex items-center gap-2 justify-center">
               <div className="w-14 h-2 bg-slate-700 rounded-none overflow-hidden">
                <div className={`h-full ${r.percentage >= 70 ? 'bg-amber-500' : 'bg-pixel-red'}`}
                 style={{ width: `${Math.min(r.percentage, 100)}%` }} />
               </div>
               <span className={`font-bold text-xs ${r.percentage < 60 ? 'text-pixel-red' : 'text-pixel-orange'}`}>
                {r.percentage}%
               </span>
              </div>
             </td>
             <td className="p-4 text-center">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none font-bold text-xs ${
               r.warningLevel === 'TEGURAN'
                ? 'bg-pixel-red/20 text-pixel-red border border-rose-500/40'
                : 'bg-amber-900/30 text-pixel-orange border border-amber-500/40'
              }`}>
               {r.warningLevel === 'TEGURAN' ? <ShieldAlert className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
               {r.warningLabel}
              </span>
             </td>
             <td className="p-4 text-xs text-pixel-lavender max-w-[180px]">
              {(r.warningReasons || []).map((reason, ri) => (
               <p key={ri} className="mt-0.5">• {reason}</p>
              ))}
             </td>
             <td className="p-4 pr-6 text-xs max-w-[200px]">
              <p className={`font-semibold ${
               r.warningLevel === 'TEGURAN' ? 'text-pixel-red' : 'text-pixel-orange'
              }`}>
               {r.actionRecommendation || (r.warningLevel === 'TEGURAN' ? 'Panggilan BK & Orang Tua' : 'Pembinaan Wali Kelas')}
              </p>
             </td>
            </tr>
           ))}
          </tbody>
         </table>
        </div>
       </div>
      </div>
     )}
    {/* ═══ TAB: Laporan Absensi Siswa ══════════════════════════════════════ */}
     {activeTab === 'attendance' && (
      <div className="space-y-4">
       {/* Summary Cards */}
       <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Total Siswa</p>
           <h3 className="text-2xl font-extrabold text-pixel-white">{attendanceStats.total}</h3>
           <p className="text-[10px] text-pixel-lavender">Keikutsertaan ekskul</p>
          </div>
          <div className="p-2.5 bg-pixel-navy rounded-none text-pixel-blue">
           <Users className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Rata-rata Kehadiran</p>
           <h3 className={`text-2xl font-extrabold ${attendanceStats.avgPct >= 80 ? 'text-pixel-green' : attendanceStats.avgPct >= 60 ? 'text-pixel-orange' : 'text-pixel-red'}`}>{attendanceStats.avgPct}%</h3>
           <p className="text-[10px] text-pixel-lavender">Dari seluruh siswa terdaftar</p>
          </div>
          <div className="p-2.5 bg-cyan-950/20 rounded-none text-cyan-400">
           <Activity className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Siswa Tertib (≥80%)</p>
           <h3 className="text-2xl font-extrabold text-pixel-green">{attendanceStats.tertib}</h3>
           <p className="text-[10px] text-pixel-lavender">Kehadiran sangat baik</p>
          </div>
          <div className="p-2.5 bg-pixel-green/10 rounded-none text-pixel-green">
           <CheckCircle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
        <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
         <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-1">
           <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Perlu Perhatian</p>
           <h3 className="text-2xl font-extrabold text-pixel-orange">{attendanceStats.perluPerhatian + attendanceStats.kritis}</h3>
           <p className="text-[10px] text-pixel-lavender">{attendanceStats.perluPerhatian} kurang aktif, {attendanceStats.kritis} kritis</p>
          </div>
          <div className="p-2.5 bg-amber-950/20 rounded-none text-pixel-orange">
           <AlertTriangle className="w-5 h-5" />
          </div>
         </CardContent>
        </Card>
       </div>

       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
            <th className="p-4 pl-6">NIS</th>
            <th className="p-4">Nama Siswa</th>
            <th className="p-4 text-center">Kelas</th>
            <th className="p-4">Ekstrakurikuler</th>
            <th className="p-4 text-center">Jenis</th>
            <th className="p-4 text-center">Sesi Terlaksana</th>
            <th className="p-4 text-center">Hadir</th>
            <th className="p-4 text-center">Izin</th>
            <th className="p-4 text-center">Alpa</th>
            <th className="p-4 min-w-[160px]">% Hadir</th>
            <th className="p-4 text-center pr-6">Status Keaktifan</th>
           </tr>
          </thead>
          <tbody className="divide-y-2 divide-pixel-gray/30">
           {attendanceReportRows.length === 0 ? (
            <tr><td colSpan="11" className="p-8 text-center text-pixel-lavender">Tidak ada laporan kehadiran yang cocok dengan filter.</td></tr>
           ) : attendanceReportRows.map((r, i) => {
            let statusLabel = 'Sangat Baik'
            let statusColor = 'text-pixel-green bg-pixel-green/10 border-emerald-500/30'
            if (r.percentage < 60) { statusLabel = 'Kritis'; statusColor = 'text-pixel-red bg-pixel-red/10 border-rose-500/30' }
            else if (r.percentage < 75) { statusLabel = 'Perlu Perhatian'; statusColor = 'text-pixel-orange bg-amber-900/20 border-amber-500/30' }
            else if (r.percentage < 85) { statusLabel = 'Baik'; statusColor = 'text-pixel-blue bg-pixel-blue/10 border-indigo-500/30' }
            return (
             <tr key={i} className={`hover:bg-pixel-navy/30 ${r.percentage < 60 ? 'bg-rose-950/5' : ''}`}>
              <td className="p-4 pl-6 font-mono text-pixel-lavender text-xs">{r.nis}</td>
              <td className="p-4 font-semibold text-pixel-white">{r.studentName}</td>
              <td className="p-4 text-center text-pixel-peach font-semibold">{r.class}</td>
              <td className="p-4 font-medium text-pixel-peach">{r.ekskulName}</td>
              <td className="p-4 text-center">
               {r.isMandatory ? (
                <span className="px-2 py-0.5 text-xs font-bold bg-indigo-900/30 text-indigo-300 border border-indigo-500/30">WAJIB</span>
               ) : (
                <span className="px-2 py-0.5 text-xs text-pixel-lavender border border-pixel-gray/30">Pilihan</span>
               )}
              </td>
              <td className="p-4 text-center font-mono text-pixel-lavender">{r.total}</td>
              <td className="p-4 text-center font-bold text-pixel-green">{r.hadir}</td>
              <td className="p-4 text-center text-pixel-orange">{r.izin}</td>
              <td className="p-4 text-center font-bold text-pixel-red">{r.alpha}</td>
              <td className="p-4">
               <div className="flex items-center gap-3">
                <div className="flex-1 h-2.5 bg-slate-700 rounded-none overflow-hidden min-w-[60px]">
                 <div className={`h-full rounded-none transition-all ${r.percentage >= 80 ? 'bg-pixel-green' : r.percentage >= 60 ? 'bg-amber-500' : 'bg-pixel-red'}`}
                  style={{ width: `${Math.min(r.percentage, 100)}%` }} />
                </div>
                <span className={`font-bold shrink-0 text-xs ${r.percentage >= 80 ? 'text-pixel-green' : r.percentage >= 60 ? 'text-pixel-orange' : 'text-pixel-red'}`}>{r.percentage}%</span>
               </div>
              </td>
              <td className="p-4 text-center pr-6">
               <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-[10px] font-bold uppercase border ${statusColor}`}>
                {statusLabel}
               </span>
              </td>
             </tr>
            )
           })}
          </tbody>
         </table>
        </div>
       </div>
      </div>
     )}
    {/* ═══ TAB: Laporan Nilai Siswa ═════════════════════════════════════════ */}
    {activeTab === 'grades' && (
     <div className="space-y-6">
      {/* Sub-tab & Periode Tracking */}
      <div className="flex flex-wrap items-center justify-between gap-3">
       <div className="flex items-center gap-2">
        <button
         type="button"
         onClick={() => setGradeViewMode('grades')}
         className={`px-4 py-2 text-xs font-pixel uppercase tracking-wider border transition-colors cursor-pointer ${
          gradeViewMode === 'grades'
           ? 'bg-pixel-green/20 text-pixel-green border-pixel-green'
           : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
         }`}
        >
         Data Nilai ({gradeReportRows.length + ungradedGradeReportRows.length})
        </button>
        <button
         type="button"
         onClick={() => setGradeViewMode('tracking')}
         className={`px-4 py-2 text-xs font-pixel uppercase tracking-wider border transition-colors cursor-pointer ${
          gradeViewMode === 'tracking'
           ? 'bg-pixel-red/20 text-pixel-red border-pixel-red'
           : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
         }`}
        >
         Tracking Pelatih ({gradeTrackingStats.incompleteCount})
        </button>
       </div>
       <div className="text-xs font-retro text-pixel-lavender bg-pixel-panel border border-pixel-gray/40 px-3 py-1.5">
        Periode Tracking: <span className="text-pixel-peach font-semibold">{targetGradeSemester} ({targetGradeAcademicYear})</span>
       </div>
      </div>

      {gradeViewMode === 'grades' ? (
       <div className="space-y-4">
        {/* Filter Status Penilaian */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-pixel-navy/40 p-3 border border-pixel-gray/30">
         <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-pixel-lavender font-semibold mr-1">Status Penilaian:</span>
          <button
           type="button"
           onClick={() => { setOnlyScale1To10(false); setGradeStatusFilter('all') }}
           className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
            !onlyScale1To10 && gradeStatusFilter === 'all'
             ? 'bg-pixel-blue/20 text-pixel-blue border-pixel-blue'
             : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
           }`}
          >
           Semua ({gradeReportRows.length + ungradedGradeReportRows.length})
          </button>
          <button
           type="button"
           onClick={() => { setOnlyScale1To10(false); setGradeStatusFilter('graded') }}
           className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
            !onlyScale1To10 && gradeStatusFilter === 'graded'
             ? 'bg-pixel-green/20 text-pixel-green border-pixel-green'
             : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
           }`}
          >
           Sudah Dinilai ({gradeReportRows.length})
          </button>
          <button
           type="button"
           onClick={() => { setOnlyScale1To10(false); setGradeStatusFilter('ungraded') }}
           className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
            !onlyScale1To10 && gradeStatusFilter === 'ungraded'
             ? 'bg-pixel-red/20 text-pixel-red border-pixel-red'
             : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
           }`}
          >
           Belum Dinilai ({ungradedGradeReportRows.length})
          </button>
         </div>
         <span className="text-[11px] text-pixel-lavender">
          Acuan Belum Dinilai: <strong className="text-pixel-peach">{targetGradeSemester} ({targetGradeAcademicYear})</strong>
         </span>
        </div>
        {scale1To10Rows.length > 0 && (
         <div className="p-3.5 bg-amber-500/10 border border-amber-400/50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-200">
           <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
           <span>
            Terdeteksi <span className="font-bold text-amber-100">{scale1To10Rows.length} data nilai</span> dengan skor berskala <span className="font-bold">1–10</span> (tidak sesuai standar 1–100).
           </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
           <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOnlyScale1To10(prev => !prev)}
            className={`text-xs h-8 ${
             onlyScale1To10
              ? 'bg-amber-500/25 border-amber-300 text-amber-100'
              : 'border-amber-400/50 text-amber-200 hover:bg-amber-500/20'
            }`}
           >
            {onlyScale1To10 ? 'Tampilkan Semua Nilai' : `Filter Skala 1–10 (${scale1To10Rows.length})`}
           </Button>
           <Button
            type="button"
            size="sm"
            onClick={() => setBulkConvertOpen(true)}
            className="bg-amber-500 text-pixel-navy hover:bg-amber-400 font-bold text-xs h-8 gap-1.5"
           >
            <Sparkles className="w-3.5 h-3.5" />
            Konversi Massal (×10)
           </Button>
          </div>
         </div>
        )}
       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
            <th className="p-4 pl-6">NIS</th>
            <th className="p-4">Nama Siswa</th>
            <th className="p-4 text-center">Kelas</th>
            <th className="p-4">Ekstrakurikuler</th>
            <th className="p-4">Pelatih</th>
            <th className="p-4 text-center">Sikap</th>
            <th className="p-4 text-center">Keterampilan</th>
            <th className="p-4 text-center">Pengetahuan</th>
            <th className="p-4 text-center">Rata-rata</th>
            <th className="p-4 text-center">Predikat</th>
            <th className="p-4 text-center">Status</th>
            <th className="p-4 max-w-[200px]">Catatan</th>
            <th className="p-4 pr-6 text-center">Aksi</th>
           </tr>
          </thead>
          <tbody className="divide-y-2 divide-pixel-gray/30">
           {displayedGradeReportRows.length === 0 ? (
            <tr><td colSpan="13" className="p-8 text-center text-pixel-lavender">Tidak ada laporan nilai yang cocok.</td></tr>
           ) : displayedGradeReportRows.map(r => (
            <tr key={r.id} className={`hover:bg-pixel-navy/30 ${r.isUngraded ? 'bg-pixel-red/5' : ''}`}>
             <td className="p-4 pl-6 font-mono text-pixel-lavender">{r.nis}</td>
             <td className="p-4 font-semibold text-pixel-white">{r.studentName}</td>
             <td className="p-4 text-center text-pixel-peach">{r.class}</td>
             <td className="p-4 font-medium text-pixel-peach">{r.ekskulName}</td>
             <td className="p-4 text-pixel-lavender text-xs">{r.coachName}</td>
             <td className={`p-4 text-center font-semibold ${isScale1To10Score(r.attitude_score) ? 'text-amber-300 underline decoration-dotted' : 'text-pixel-peach'}`} title={isScale1To10Score(r.attitude_score) ? 'Terindikasi skala 1-10' : undefined}>{r.attitude}</td>
             <td className={`p-4 text-center font-semibold ${isScale1To10Score(r.skill_score) ? 'text-amber-300 underline decoration-dotted' : 'text-pixel-peach'}`} title={isScale1To10Score(r.skill_score) ? 'Terindikasi skala 1-10' : undefined}>{r.skill}</td>
             <td className={`p-4 text-center font-semibold ${isScale1To10Score(r.activity_score) ? 'text-amber-300 underline decoration-dotted' : 'text-pixel-peach'}`} title={isScale1To10Score(r.activity_score) ? 'Terindikasi skala 1-10' : undefined}>{r.activity}</td>
             <td className="p-4 text-center font-extrabold text-pixel-white">{r.avg}</td>
             <td className="p-4 text-center">
              {r.isUngraded ? (
               <span className="text-pixel-lavender font-mono">-</span>
              ) : (
               <span className={`inline-block w-7 h-7 rounded-none leading-7 text-center font-black text-xs ${
                r.predikat === 'A' ? 'bg-pixel-green/10 text-pixel-green border border-emerald-200' :
                r.predikat === 'B' ? 'bg-blue-50 text-pixel-blue border border-blue-200' :
                r.predikat === 'C' ? 'bg-amber-50 text-pixel-orange border border-amber-200' :
                'bg-pixel-red/10 text-pixel-red border border-rose-200'
               }`}>{r.predikat}</span>
              )}
             </td>
             <td className="p-4 text-center">
              {r.isUngraded ? (
               <span className="inline-flex items-center px-2 py-0.5 rounded-none text-[10px] font-bold uppercase bg-pixel-red/10 text-pixel-red border border-pixel-red/30 whitespace-nowrap">
                Belum Dinilai
               </span>
              ) : (
               <span className="inline-flex items-center px-2 py-0.5 rounded-none text-[10px] font-bold uppercase bg-pixel-green/10 text-pixel-green border border-pixel-green/30 whitespace-nowrap">
                Sudah Dinilai
               </span>
              )}
             </td>
             <td className="p-4 text-pixel-lavender italic text-xs truncate max-w-[200px]" title={r.notes}>{r.notes}</td>
             <td className="p-4 pr-6 text-center">
              <div className="inline-flex items-center justify-center gap-1.5">
               {!r.isUngraded && (
                <Button
                 variant="outline"
                 size="sm"
                 onClick={() => setEditingGrade({
                  id: r.id,
                  studentName: r.studentName,
                  nis: r.nis,
                  class: r.class,
                  ekskulName: r.ekskulName,
                  semester: r.semester,
                  academicYear: r.academicYear,
                  attitude_score: r.attitude_score,
                  skill_score: r.skill_score,
                  activity_score: r.activity_score,
                  notes: r.rawNotes,
                 })}
                 className="gap-1 text-xs text-pixel-blue border-pixel-blue/40 hover:bg-pixel-blue/10"
                 title="Edit Nilai Siswa"
                >
                 <Pencil className="w-3.5 h-3.5" />
                 Edit
                </Button>
               )}
               <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedHistoryStudent({
                 id: r.studentId,
                 full_name: r.studentName,
                 nis: r.nis,
                 class: r.class
                })}
                className="gap-1 text-xs text-pixel-peach border-pixel-gray/40 hover:bg-pixel-peach/10"
                title="Lihat Riwayat Nilai Siswa"
               >
                <History className="w-3.5 h-3.5" />
                Riwayat
               </Button>
              </div>
             </td>
            </tr>
           ))}
          </tbody>
         </table>
        </div>
       </div>
       </div>
      ) : (
       <div className="space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
         <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
           <div className="space-y-1">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Total Ekskul Aktif</p>
            <h3 className="text-2xl font-extrabold text-pixel-white">{gradeTrackingStats.total}</h3>
           </div>
           <div className="p-2.5 bg-pixel-navy rounded-none text-pixel-blue">
            <Users className="w-5 h-5" />
           </div>
          </CardContent>
         </Card>

         <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
           <div className="space-y-1">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Lengkap</p>
            <h3 className="text-2xl font-extrabold text-pixel-green">{gradeTrackingStats.completed}</h3>
           </div>
           <div className="p-2.5 bg-pixel-green/10 rounded-none text-pixel-green">
            <CheckCircle className="w-5 h-5" />
           </div>
          </CardContent>
         </Card>

         <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
           <div className="space-y-1">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Sebagian</p>
            <h3 className="text-2xl font-extrabold text-pixel-orange">{gradeTrackingStats.partial}</h3>
           </div>
           <div className="p-2.5 bg-amber-950/20 rounded-none text-pixel-orange">
            <AlertCircle className="w-5 h-5" />
           </div>
          </CardContent>
         </Card>

         <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
          <CardContent className="p-5 flex items-center justify-between">
           <div className="space-y-1">
            <p className="font-retro text-[10px] text-pixel-lavender uppercase tracking-wider">Belum Menilai</p>
            <h3 className="text-2xl font-extrabold text-pixel-red">{gradeTrackingStats.notStarted}</h3>
           </div>
           <div className="p-2.5 bg-pixel-red/10 rounded-none text-pixel-red">
            <X className="w-5 h-5" />
           </div>
          </CardContent>
         </Card>
        </div>

        {/* Broadcast WhatsApp & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-pixel-navy/50 p-4 border border-pixel-gray/30">
         <div className="space-y-1">
          <h4 className="font-bold text-sm text-pixel-white">Rekap Penilaian Pelatih</h4>
          <p className="text-xs text-pixel-lavender">Salin format laporan pengingat untuk seluruh pelatih yang belum melengkapi penilaian siswa.</p>
         </div>
         <Button onClick={copyAllGradeTrackingToWhatsApp} className="bg-pixel-green hover:bg-pixel-green/90 text-pixel-navy font-bold shadow-pixel-sm flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4" />
          Salin Laporan WA (Semua)
         </Button>
        </div>

        {/* Tracking Table */}
        <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
         <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
          <table className="w-full text-left border-collapse text-sm">
           <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
            <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
             <th className="p-4 pl-6 w-12">No</th>
             <th className="p-4">Ekstrakurikuler</th>
             <th className="p-4">Pelatih</th>
             <th className="p-4 text-center">Siswa Terdaftar</th>
             <th className="p-4 text-center">Sudah Dinilai</th>
             <th className="p-4 text-center">Belum Dinilai</th>
             <th className="p-4 text-center">Status</th>
             <th className="p-4 text-center pr-6">Aksi</th>
            </tr>
           </thead>
           <tbody className="divide-y-2 divide-pixel-gray/30">
            {gradeTrackingRows.length === 0 ? (
             <tr><td colSpan="8" className="p-8 text-center text-pixel-lavender">Tidak ada ekskul yang cocok.</td></tr>
            ) : gradeTrackingRows.map((r, idx) => (
             <tr key={r.id} className="hover:bg-pixel-navy/30">
              <td className="p-4 pl-6 font-mono text-pixel-lavender">{idx + 1}</td>
              <td className="p-4 font-semibold text-pixel-white">{r.name}</td>
              <td className="p-4 text-pixel-peach text-sm">{r.coachName}</td>
              <td className="p-4 text-center font-bold text-pixel-white">{r.totalStudents}</td>
              <td className="p-4 text-center font-bold text-pixel-green">{r.gradedCount} ({r.percentage}%)</td>
              <td className="p-4 text-center font-bold text-pixel-red">{r.pendingCount}</td>
              <td className="p-4 text-center">
               <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none text-[10px] font-bold uppercase ${
                r.status === 'not_started' ? 'bg-pixel-red/10 text-pixel-red border border-pixel-red/30' :
                r.status === 'partial' ? 'bg-amber-900/30 text-pixel-orange border border-pixel-orange/30' :
                'bg-pixel-green/10 text-pixel-green border border-pixel-green/30'
               }`}>
                {r.status === 'not_started' ? 'Belum Menilai' :
                 r.status === 'partial' ? 'Sebagian' : 'Lengkap'}
               </span>
              </td>
              <td className="p-4 text-center pr-6 text-2xs">
               {r.status !== 'completed' ? (
                <div className="flex items-center justify-center gap-2">
                 <Button size="xs" variant="outline" onClick={() => setSelectedTrackingEkskul(r)} className="border-pixel-blue/50 hover:bg-pixel-blue/10 text-pixel-blue text-2xs gap-1">
                  <Eye className="w-3 h-3" />
                  Lihat Siswa
                 </Button>
                 <Button size="xs" variant="outline" onClick={() => copySingleGradeTrackingToWhatsApp(r)} className="border-pixel-gray hover:bg-pixel-navy/50 text-pixel-peach text-2xs">
                  Salin Pengingat
                 </Button>
                </div>
               ) : (
                <span className="text-pixel-green font-semibold">✓ Lengkap</span>
               )}
              </td>
             </tr>
            ))}
           </tbody>
          </table>
         </div>
        </div>
       </div>
      )}
     </div>
    )}

    {/* ═══ TAB: Kehadiran Pelatih ═══════════════════════════════════════════ */}
    {activeTab === 'coachSessions' && (
     <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
      <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
       <table className="w-full text-left border-collapse text-sm">
        <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
         <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
          <th className="p-4 pl-6">Nama Pelatih</th>
          <th className="p-4">Email</th>
          <th className="p-4">Ekstrakurikuler</th>
          <th className="p-4 text-center">Periode</th>
          <th className="p-4 text-center">Total Sesi</th>
          <th className="p-4 text-center pr-6">Aksi</th>
         </tr>
        </thead>
        <tbody className="divide-y-2 divide-pixel-gray/30">
         {coachSessionReportRows.length === 0 ? (
          <tr><td colSpan="6" className="p-8 text-center text-pixel-lavender">Tidak ada data rekap sesi pelatih.</td></tr>
         ) : coachSessionReportRows.map((r, idx) => (
          <tr key={idx} className="hover:bg-pixel-navy/30">
           <td className="p-4 pl-6 font-semibold text-pixel-white">{r.coachName}</td>
           <td className="p-4 text-pixel-lavender">{r.coachEmail}</td>
           <td className="p-4 font-medium text-pixel-peach">{r.ekskulName}</td>
           <td className="p-4 text-center text-pixel-peach font-medium">{formatPeriodShortIndo(r.periodKey)}</td>
           <td className="p-4 text-center pr-6 font-bold text-pixel-blue">{r.sessionsCount} Sesi</td>
           <td className="p-4 text-center pr-6 space-x-2">
            <Button variant="ghost" size="sm" onClick={() => setSelectedSessionGroup(r)}
             className="text-pixel-blue hover:text-indigo-700 hover:bg-pixel-blue/10 font-semibold text-xs">
             Lihat Detail
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportCoachSessionsDetailToExcel(r)}
             className="text-pixel-green hover:text-pixel-green hover:bg-pixel-green/10 border-emerald-200 hover:border-emerald-300 font-semibold text-xs gap-1">
             <Download className="w-3.5 h-3.5" />
             Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => exportCoachSessionsDetailToPDF(r)}
             className="text-pixel-peach hover:text-pixel-peach hover:bg-pixel-peach/10 border-orange-200 hover:border-orange-300 font-semibold text-xs gap-1">
             <Download className="w-3.5 h-3.5" />
             PDF
            </Button>
           </td>
          </tr>
         ))}
        </tbody>
       </table>
      </div>
     </div>
    )}

    {/* ═══ TAB: Keaktifan Ekskul ═══════════════════════════════════════════ */}
    {activeTab === 'activity' && (
     <div className="space-y-6">
      <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
       <div className="p-4 bg-pixel-navy/50 border-b border-pixel-gray/30">
        <h3 className="font-bold text-pixel-white flex items-center gap-2">
         <BarChart2 className="w-4 h-4 text-pixel-blue" />
         Ranking Keaktifan Ekstrakurikuler
        </h3>
        <p className="text-xs text-pixel-lavender mt-1">Berdasarkan total sesi yang telah terlaksana. Tren dihitung dari perbandingan 3 bulan terakhir vs 3 bulan sebelumnya.</p>
       </div>
       <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
        <table className="w-full text-left border-collapse text-sm">
         <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
          <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
           <th className="p-4 pl-6 text-center w-12">#</th>
           <th className="p-4">Ekstrakurikuler</th>
           <th className="p-4">Pelatih</th>
           <th className="p-4 text-center">Total Sesi</th>
           <th className="p-4 text-center">3 Bln Terakhir</th>
           <th className="p-4 text-center">3 Bln Sebelumnya</th>
           <th className="p-4 text-center">Tren</th>
           <th className="p-4 text-center">Rata-rata Kehadiran</th>
           <th className="p-4 text-center pr-6">Status</th>
          </tr>
         </thead>
         <tbody className="divide-y divide-pixel-gray/20">
          {ekskulActivityRanking.length === 0 ? (
           <tr><td colSpan="9" className="p-8 text-center text-pixel-lavender">Tidak ada data keaktifan.</td></tr>
          ) : ekskulActivityRanking.map((e, i) => (
           <tr key={e.id} className="hover:bg-pixel-navy/30">
            <td className="p-4 pl-6 text-center font-bold text-pixel-lavender">
             {i < 3 ? ['🥇','🥈','🥉'][i] : i + 1}
            </td>
            <td className="p-4 font-semibold text-pixel-white">{e.name}</td>
            <td className="p-4 text-pixel-peach text-sm">{e.coachName}</td>
            <td className="p-4 text-center font-bold text-pixel-blue">{e.totalSessions}</td>
            <td className="p-4 text-center font-semibold text-pixel-white">{e.recentCount}</td>
            <td className="p-4 text-center text-pixel-lavender">{e.prevCount}</td>
            <td className="p-4 text-center">
             <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-xs font-bold ${
              e.trend === 'Meningkat' ? 'bg-pixel-green/10 text-pixel-green' :
              e.trend === 'Menurun' ? 'bg-pixel-red/10 text-pixel-red' :
              'bg-pixel-panel text-pixel-lavender border border-pixel-gray/30'
             }`}>
              {e.trend === 'Meningkat' ? <TrendingUp className="w-3 h-3" /> :
               e.trend === 'Menurun' ? <TrendingDown className="w-3 h-3" /> :
               <Minus className="w-3 h-3" />}
              {e.trend}
             </span>
            </td>
            <td className="p-4 text-center">
             <span className={`font-bold text-sm ${
              e.avgAttendance >= 80 ? 'text-pixel-green' :
              e.avgAttendance >= 60 ? 'text-pixel-orange' : 'text-pixel-red'
             }`}>{e.avgAttendance}%</span>
            </td>
            <td className="p-4 text-center pr-6">
             <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-none text-2xs font-bold uppercase ${
              e.isActive ? 'bg-pixel-green/10 text-pixel-green' : 'bg-slate-100 text-pixel-lavender'
             }`}>{e.isActive ? 'Aktif' : 'Non-aktif'}</span>
            </td>
           </tr>
          ))}
         </tbody>
        </table>
       </div>
      </div>
     </div>
    )}

    {/* ═══ TAB: Evaluasi Pelatih ═══════════════════════════════════════════ */}
    {activeTab === 'coachEvaluations' && (
     <div className="space-y-6">
      {/* Sub-tab & Periode Tracking */}
      <div className="flex flex-wrap items-center justify-between gap-3">
       <div className="flex items-center gap-2">
        <button
         type="button"
         onClick={() => setEvalViewMode('submitted')}
         className={`px-4 py-2 text-xs font-pixel uppercase tracking-wider border transition-colors cursor-pointer ${
          evalViewMode === 'submitted'
           ? 'bg-pixel-green/20 text-pixel-green border-pixel-green'
           : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
         }`}
        >
         Sudah Mengisi ({filteredCoachEvaluations.length})
        </button>
        <button
         type="button"
         onClick={() => setEvalViewMode('pending')}
         className={`px-4 py-2 text-xs font-pixel uppercase tracking-wider border transition-colors cursor-pointer ${
          evalViewMode === 'pending'
           ? 'bg-pixel-red/20 text-pixel-red border-pixel-red'
           : 'bg-pixel-panel text-pixel-lavender border-pixel-gray/40 hover:text-pixel-white'
         }`}
        >
         Belum Mengisi ({pendingCoachEvaluations.length})
        </button>
       </div>
       <div className="text-xs font-retro text-pixel-lavender bg-pixel-panel border border-pixel-gray/40 px-3 py-1.5">
        Periode Tracking: <span className="text-pixel-peach font-semibold">Semester {targetEvalSemester} ({targetEvalAcademicYear})</span>
       </div>
      </div>

      {/* Metrik Ringkas Evaluasi */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
       <Card className="bg-pixel-panel border border-pixel-gray/40">
        <CardContent className="p-4 flex items-center gap-3">
         <div className="p-3 bg-pixel-blue/20 rounded-none border border-pixel-blue/40">
          <Users className="w-6 h-6 text-pixel-blue" />
         </div>
         <div>
          <p className="text-xs text-pixel-lavender font-retro">Target Siswa Aktif</p>
          <p className="text-2xl font-pixel text-pixel-white">{evalTrackingStats.totalTarget}</p>
         </div>
        </CardContent>
       </Card>

       <Card className="bg-pixel-panel border border-pixel-gray/40">
        <CardContent className="p-4 flex items-center gap-3">
         <div className="p-3 bg-pixel-green/20 rounded-none border border-pixel-green/40">
          <CheckCircle className="w-6 h-6 text-pixel-green" />
         </div>
         <div>
          <p className="text-xs text-pixel-lavender font-retro">Sudah Mengisi ({evalTrackingStats.completionPct}%)</p>
          <p className="text-2xl font-pixel text-pixel-green">{evalTrackingStats.totalSubmitted}</p>
         </div>
        </CardContent>
       </Card>

       <Card className="bg-pixel-panel border border-pixel-gray/40">
        <CardContent className="p-4 flex items-center gap-3">
         <div className="p-3 bg-pixel-red/20 rounded-none border border-pixel-red/40">
          <AlertTriangle className="w-6 h-6 text-pixel-red" />
         </div>
         <div>
          <p className="text-xs text-pixel-lavender font-retro">Belum Mengisi</p>
          <p className="text-2xl font-pixel text-pixel-red">{evalTrackingStats.totalPending}</p>
         </div>
        </CardContent>
       </Card>

       <Card className="bg-pixel-panel border border-pixel-gray/40">
        <CardContent className="p-4 flex items-center gap-3">
         <div className="p-3 bg-pixel-yellow/20 rounded-none border border-pixel-yellow/40">
          <Star className="w-6 h-6 fill-pixel-yellow text-pixel-yellow" />
         </div>
         <div>
          <p className="text-xs text-pixel-lavender font-retro">Rata-rata Skor Bintang</p>
          <p className="text-2xl font-pixel text-pixel-yellow">
           {coachEvaluations.length > 0 
            ? (coachEvaluations.reduce((acc, c) => acc + (c.rating || 0), 0) / coachEvaluations.length).toFixed(1) 
            : '0'}/5
          </p>
         </div>
        </CardContent>
       </Card>
      </div>

      {/* Tabel Evaluasi Pelatih / Belum Mengisi */}
      {evalViewMode === 'submitted' ? (
       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold text-xs font-pixel uppercase tracking-wider">
            <th className="p-3">No</th>
            <th className="p-3">Pelatih</th>
            <th className="p-3">Ekstrakurikuler</th>
            <th className="p-3">Siswa (Penilai)</th>
            <th className="p-3">Kelas</th>
            <th className="p-3">Semester</th>
            <th className="p-3">Rating</th>
            <th className="p-3 min-w-[200px]">Masukan / Saran</th>
            <th className="p-3">Tanggal</th>
           </tr>
          </thead>
          <tbody className="divide-y divide-pixel-gray/20">
           {filteredCoachEvaluations.length > 0 ? (
            filteredCoachEvaluations.map((ev, idx) => (
             <tr key={ev.id} className="hover:bg-pixel-navy/30 transition-colors">
              <td className="p-3 text-pixel-lavender font-mono text-xs">{idx + 1}</td>
              <td className="p-3 font-semibold text-pixel-white">
               {ev.coach?.full_name || 'Pelatih'}
              </td>
              <td className="p-3 text-pixel-peach">
               {ev.extracurricular?.name || 'Ekskul'}
              </td>
              <td className="p-3 text-pixel-white font-retro">
               <div>{ev.student?.full_name || 'Siswa'}</div>
               <div className="text-[10px] text-pixel-lavender font-mono">NIS: {ev.student?.nis || '-'}</div>
              </td>
              <td className="p-3 text-pixel-lavender font-mono text-xs">
               {ev.student?.class || '-'}
              </td>
              <td className="p-3 text-pixel-lavender text-xs">
               {ev.semester} ({ev.academic_year})
              </td>
              <td className="p-3">
               <div className="flex items-center gap-1 text-pixel-yellow">
                <Star className="w-4 h-4 fill-pixel-yellow" />
                <span className="font-bold">{ev.rating}/5</span>
               </div>
              </td>
              <td className="p-3 text-xs text-pixel-white italic font-retro">
               "{ev.feedback || <span className="text-pixel-lavender not-italic">-</span>}"
              </td>
              <td className="p-3 text-pixel-lavender text-xs font-mono">
               {ev.created_at ? formatDateIndo(ev.created_at) : '-'}
              </td>
             </tr>
            ))
           ) : (
            <tr>
             <td colSpan={9} className="p-8 text-center text-pixel-lavender text-xs">
              Tidak ada data evaluasi pelatih yang sesuai dengan filter.
             </td>
            </tr>
           )}
          </tbody>
         </table>
        </div>
       </div>
      ) : (
       <div className="bg-pixel-panel border border-pixel-gray/30 rounded-none shadow-pixel-sm overflow-hidden">
        <div className="overflow-auto max-h-[calc(100vh-280px)] relative">
         <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
           <tr className="bg-pixel-navy/75 border-b border-pixel-gray/30 text-pixel-lavender font-semibold text-xs font-pixel uppercase tracking-wider">
            <th className="p-3">No</th>
            <th className="p-3">Siswa</th>
            <th className="p-3">Kelas</th>
            <th className="p-3">Ekstrakurikuler</th>
            <th className="p-3">Pelatih</th>
            <th className="p-3">Periode</th>
            <th className="p-3">Status</th>
           </tr>
          </thead>
          <tbody className="divide-y divide-pixel-gray/20">
           {pendingCoachEvaluations.length > 0 ? (
            pendingCoachEvaluations.map((item, idx) => (
             <tr key={item.id} className="hover:bg-pixel-navy/30 transition-colors">
              <td className="p-3 text-pixel-lavender font-mono text-xs">{idx + 1}</td>
              <td className="p-3 text-pixel-white font-retro">
               <div className="font-semibold">{item.studentName}</div>
               <div className="text-[10px] text-pixel-lavender font-mono">NIS: {item.studentNis}</div>
              </td>
              <td className="p-3 text-pixel-lavender font-mono text-xs">{item.studentClass}</td>
              <td className="p-3 text-pixel-peach font-semibold">{item.ekskulName}</td>
              <td className="p-3 text-pixel-white text-xs">{item.coachNames}</td>
              <td className="p-3 text-pixel-lavender text-xs">
               {item.semester} ({item.academicYear})
              </td>
              <td className="p-3">
               <span className="inline-flex items-center gap-1 px-2 py-0.5 text-2xs font-bold uppercase bg-pixel-red/15 text-pixel-red border border-pixel-red/40">
                Belum Mengisi
               </span>
              </td>
             </tr>
            ))
           ) : (
            <tr>
             <td colSpan={7} className="p-8 text-center text-pixel-green text-xs">
              Semua siswa aktif sesuai filter sudah mengisi penilaian pelatih!
             </td>
            </tr>
           )}
          </tbody>
         </table>
        </div>
       </div>
      )}
     </div>
    )}
   </div>

   {/* ═══ Modal: Daftar Siswa Belum Dinilai per Ekskul ═════════════════════ */}
   {selectedTrackingEkskul && (
    <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
     <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
      <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
       <div>
        <h3 className="font-bold text-pixel-white text-lg flex items-center gap-2">
         <Users className="w-5 h-5 text-pixel-orange" />
         Siswa Belum Dinilai — {selectedTrackingEkskul.name}
        </h3>
        <p className="text-xs text-pixel-lavender mt-0.5">
         Pelatih: <span className="font-semibold text-pixel-peach">{selectedTrackingEkskul.coachName}</span> | Periode: <span className="font-semibold text-pixel-peach">{targetGradeSemester} ({targetGradeAcademicYear})</span>
        </p>
       </div>
       <Button onClick={() => setSelectedTrackingEkskul(null)} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
        <X className="w-4 h-4" />
       </Button>
      </div>

      <div className="p-6 overflow-y-auto max-h-[420px] space-y-3">
       <div className="flex items-center justify-between text-xs text-pixel-lavender bg-pixel-navy/60 px-3 py-2 border border-pixel-gray/30">
        <span>Sudah dinilai: <strong className="text-pixel-green">{selectedTrackingEkskul.gradedCount}</strong> / {selectedTrackingEkskul.totalStudents} siswa</span>
        <span>Belum dinilai: <strong className="text-pixel-red">{selectedTrackingEkskul.pendingCount} siswa</strong></span>
       </div>

       <table className="w-full text-left border-collapse text-sm">
        <thead className="bg-pixel-navy border-b border-pixel-gray/30 text-pixel-lavender font-semibold">
         <tr>
          <th className="p-3 w-12">No</th>
          <th className="p-3">NIS</th>
          <th className="p-3">Nama Siswa</th>
          <th className="p-3">Kelas</th>
         </tr>
        </thead>
        <tbody className="divide-y divide-pixel-gray/30">
         {(selectedTrackingEkskul.pendingStudents || []).map((student, idx) => (
          <tr key={student.studentId} className="hover:bg-pixel-navy/30">
           <td className="p-3 font-mono text-pixel-lavender">{idx + 1}</td>
           <td className="p-3 font-mono text-pixel-lavender">{student.nis}</td>
           <td className="p-3 font-semibold text-pixel-white">{student.fullName}</td>
           <td className="p-3 text-pixel-peach">{student.studentClass}</td>
          </tr>
         ))}
        </tbody>
       </table>
      </div>

      <div className="px-6 py-4 border-t border-pixel-gray/30 bg-pixel-navy flex justify-end gap-2">
       <Button onClick={() => copySingleGradeTrackingToWhatsApp(selectedTrackingEkskul)} className="bg-pixel-green hover:bg-pixel-green/90 text-pixel-navy font-bold shadow-pixel-sm flex items-center gap-1.5">
        <ClipboardCheck className="w-4 h-4" />
        Salin Pengingat WA (Dengan Daftar Siswa)
       </Button>
       <Button onClick={() => setSelectedTrackingEkskul(null)} variant="outline">Tutup</Button>
      </div>
     </div>
    </div>
   )}

   {/* ═══ Modal: Detail Sesi Pelatih ════════════════════════════════════════ */}
   {selectedSessionGroup && (
    <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
     <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
      <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
       <div>
        <h3 className="font-bold text-pixel-white text-lg flex items-center gap-2">
         <BookOpen className="w-5 h-5 text-pixel-blue" />
         Detail Sesi Latihan
        </h3>
        <p className="text-xs text-pixel-lavender mt-0.5">
         Pelatih: <span className="font-semibold text-pixel-peach">{selectedSessionGroup.coachName}</span> | Ekskul: <span className="font-semibold text-pixel-peach">{selectedSessionGroup.ekskulName}</span>
        </p>
       </div>
       <Button onClick={() => setSelectedSessionGroup(null)} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
        <X className="w-4 h-4" />
       </Button>
      </div>

      <div className="p-6 overflow-y-auto max-h-[400px] space-y-4">
       <p className="font-retro text-lg text-pixel-white">
        Riwayat Sesi untuk Periode {formatPeriodIndo(selectedSessionGroup.periodKey)}
       </p>
       <div className="space-y-3">
        {(() => {
         const modalDateCounts = (selectedSessionGroup.sessionsList || []).reduce((acc, s) => {
          if (s.session_date) acc[s.session_date] = (acc[s.session_date] || 0) + 1
          return acc
         }, {})
         return selectedSessionGroup.sessionsList.map((session, sIdx) => {
          const isDuplicateDate = modalDateCounts[session.session_date] > 1
          return (
           <div key={session.id || sIdx} className="bg-pixel-navy border border-pixel-gray/30 p-4 rounded-none space-y-2">
            <div className="flex justify-between items-center">
             <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none bg-pixel-blue/10 text-indigo-700 font-retro text-base font-mono">
               <Calendar className="w-3.5 h-3.5" />
               {new Date(session.session_date).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </span>
              {isDuplicateDate && (
               <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-mono font-bold">
                ⚠️ Sesi Ganda
               </span>
              )}
             </div>
             <Button
              variant="ghost"
              size="icon"
              title="Hapus Sesi"
              onClick={async () => {
               if (!window.confirm(`Hapus sesi tanggal ${formatDateIndo(session.session_date)} (${session.topic || 'Tanpa topik'})? Data absensi pada sesi ini akan ikut terhapus.`)) return
               try {
                const { error } = await supabase.from('sessions').delete().eq('id', session.id)
                if (error) throw error
                toast.success('Sesi berhasil dihapus')
                soundManager.playCoin()
                
                // Update data di modal secara langsung
                const updatedList = selectedSessionGroup.sessionsList.filter(s => s.id !== session.id)
                if (updatedList.length === 0) {
                 setSelectedSessionGroup(null)
                } else {
                 setSelectedSessionGroup({
                  ...selectedSessionGroup,
                  sessionsList: updatedList,
                  sessionsCount: updatedList.length
                 })
                }
                await fetchRecapData()
               } catch (err) {
                toast.error('Gagal menghapus sesi: ' + err.message)
               }
              }}
              className="h-8 w-8 text-pixel-red/80 hover:text-pixel-red hover:bg-pixel-red/10 rounded-none"
             >
              <Trash2 className="w-4 h-4" />
             </Button>
            </div>
            <div>
             <p className="text-sm font-bold text-pixel-white">{session.topic || 'Sesi Umum'}</p>
             <p className="text-xs text-pixel-lavender mt-1 whitespace-pre-line">{session.notes || 'Tidak ada catatan.'}</p>
            </div>
           </div>
          )
         })
        })()}
       </div>
      </div>

      <div className="px-6 py-4 border-t border-pixel-gray/30 bg-pixel-navy flex justify-end gap-2">
       <Button onClick={() => exportCoachSessionsDetailToExcel(selectedSessionGroup)}
        className="bg-emerald-600 hover:bg-emerald-700 text-pixel-white shadow-pixel-sm flex items-center gap-1.5">
        <Download className="w-4 h-4" />
        Unduh Form Excel
       </Button>
       <Button onClick={() => exportCoachSessionsDetailToPDF(selectedSessionGroup)}
        className="bg-orange-600 hover:bg-orange-700 text-pixel-white shadow-pixel-sm flex items-center gap-1.5">
        <Download className="w-4 h-4" />
        Unduh Form PDF
       </Button>
       <Button onClick={() => setSelectedSessionGroup(null)} variant="outline">Tutup</Button>
      </div>
     </div>
    </div>
   )}

   {/* Student Full Grade History Modal (Admin) */}
   <StudentFullGradeHistoryModal
    isOpen={!!selectedHistoryStudent}
    onClose={() => setSelectedHistoryStudent(null)}
    student={selectedHistoryStudent}
   />

   {/* Grade Audit Logs Modal (Admin) */}
   <GradeAuditLogsModal
    isOpen={auditLogsOpen}
    onClose={() => setAuditLogsOpen(false)}
   />

   {/* Edit Grade Modal (Admin) */}
   <EditGradeModal
    isOpen={!!editingGrade}
    onClose={() => setEditingGrade(null)}
    grade={editingGrade}
    onSaved={(gradeId, updates) => {
     setGrades(prev => prev.map(g => g.id === gradeId ? { ...g, ...updates } : g))
    }}
   />

   {/* Bulk Scale 1-10 -> 10-100 Convert Modal (Admin) */}
   <BulkScaleConvertModal
    isOpen={bulkConvertOpen}
    onClose={() => setBulkConvertOpen(false)}
    rows={scale1To10Rows}
    onConverted={(updatedMap) => {
     setGrades(prev => prev.map(g => updatedMap.has(g.id) ? { ...g, ...updatedMap.get(g.id) } : g))
     setOnlyScale1To10(false)
    }}
   />
  </div>
 )
}
