import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { useParentChildren } from '../../hooks/useParentChildren'
import { supabase } from '../../lib/supabaseClient'
import AnnouncementBanner from '../../components/shared/AnnouncementBanner'
import { 
 Waves, CalendarDays, Clock, ChevronRight, 
 TrendingUp, AlertCircle, CheckCircle2, Loader2, AlertTriangle
} from 'lucide-react'
import { isSessionApplicableToStudent, evaluateAttendanceRisk } from '../../utils/attendanceRiskEngine'
import { enrichGradeStats } from '../../utils/gradeUtils'

function SkeletonCard() {
 return (
 <div className="bg-pixel-panel rounded-none p-5 shadow-pixel-sm border border-pixel-gray/40 animate-pulse">
 <div className="h-4 bg-pixel-panel-light rounded-none border border-pixel-gray/30 w-2/3 mb-3"></div>
 <div className="h-3 bg-pixel-panel-light/70 rounded-none w-1/2 mb-4"></div>
 <div className="h-2 bg-pixel-navy rounded-none border border-pixel-gray/30 w-full mb-2"></div>
 <div className="h-3 bg-pixel-panel-light rounded-none border border-pixel-gray/30 w-1/4"></div>
 </div>
 )
}

function AttendanceBadge({ pct }) {
 if (pct >= 75) return <span className="font-retro text-base text-pixel-green">{pct}%</span>
 if (pct >= 50) return <span className="font-retro text-base text-pixel-orange">{pct}%</span>
 return <span className="font-retro text-base text-pixel-red">{pct}%</span>
}

function progressColor(pct) {
 if (pct >= 75) return 'bg-pixel-green/100'
 if (pct >= 50) return 'bg-amber-500'
 return 'bg-pixel-red/100'
}

export default function ParentDashboard() {
 const { user } = useAuthStore()
 const { selectedChild, children, loading: childrenLoading, fetchChildren } = useParentChildren()
 const studentId = selectedChild?.id

 const [enrollments, setEnrollments] = useState([])
 const [upcomingSessions, setUpcomingSessions] = useState([])
 const [warnings, setWarnings] = useState([])
 const [loading, setLoading] = useState(true)
 const [showAll, setShowAll] = useState(false)

 // Trigger fetchChildren from dashboard if not yet loaded
 useEffect(() => {
 if (user && !selectedChild && !childrenLoading && children.length === 0) {
 const loadChildren = async () => {
 const { data } = await supabase.from('users').select('*').eq('id', user.id).single()
 if (data) {
 fetchChildren(user.id, data.full_name, data.student_id)
 }
 }
 loadChildren()
 }
 }, [user, selectedChild, childrenLoading, children.length, fetchChildren])

 useEffect(() => {
 if (studentId) {
 fetchDashboardData()

 const channel = supabase
 .channel(`parent-dash-${studentId}`)
 .on('postgres_changes', {
 event: '*',
 schema: 'public',
 table: 'attendances',
 filter: `student_id=eq.${studentId}`
 }, () => fetchDashboardData())
 .on('postgres_changes', {
 event: '*',
 schema: 'public',
 table: 'grades',
 filter: `student_id=eq.${studentId}`
 }, () => fetchDashboardData())
 .subscribe()

 return () => {
 supabase.removeChannel(channel)
 }
 } else {
 setEnrollments([])
 setUpcomingSessions([])
 setWarnings([])
 }
 }, [studentId, selectedChild, fetchDashboardData])

 const fetchDashboardData = useCallback(async () => {
 if (!studentId) return
 setLoading(true)
 try {
 // Fetch enrollments + extracurricular info
 const { data: enrollData, error: eErr } = await supabase
 .from('enrollments')
 .select(`
 id, semester, academic_year, status,
 extracurriculars(id, name, schedule, description, coach_id, is_mandatory, mandatory_class,
 coach:coach_id(full_name), coach2:coach_id_2(full_name), coach3:coach_id_3(full_name)
 )
 `)
 .eq('student_id', studentId)
 .eq('status', 'active')

 if (eErr) throw eErr

 if (!enrollData || enrollData.length === 0) {
 setEnrollments([])
 setWarnings([])
 setUpcomingSessions([])
 setLoading(false)
 return
 }

 const ekskulIds = enrollData.map(e => e.extracurriculars?.id).filter(Boolean)
 const student = selectedChild || { id: studentId }

 const today = new Date()
 const todayStr = today.toISOString().split('T')[0]
 const weekEnd = new Date(today)
 weekEnd.setDate(today.getDate() + 7)
 const weekEndStr = weekEnd.toISOString().split('T')[0]

 // Batch fetch all data in 1 single round trip
 const [sessionsRes, attRes, spRes, gradesRes, upcomingRes] = await Promise.all([
 ekskulIds.length > 0
   ? supabase
       .from('sessions')
       .select('id, session_date, topic, is_special_training, target_class, attendance_submitted, extracurricular_id')
       .in('extracurricular_id', ekskulIds)
       .order('session_date', { ascending: false })
   : Promise.resolve({ data: [] }),
 supabase
   .from('attendances')
   .select('id, session_id, status, notes')
   .eq('student_id', studentId),
 supabase
   .from('special_session_participants')
   .select('session_id, student_id')
   .eq('student_id', studentId),
 ekskulIds.length > 0
   ? supabase
       .from('grades')
       .select('attitude_score, skill_score, activity_score, semester, extracurricular_id, graded_at')
       .eq('student_id', studentId)
       .in('extracurricular_id', ekskulIds)
       .order('graded_at', { ascending: false })
   : Promise.resolve({ data: [] }),
 ekskulIds.length > 0
   ? supabase
       .from('sessions')
       .select('id, session_date, topic, is_special_training, event_name, extracurriculars(name)')
       .in('extracurricular_id', ekskulIds)
       .gte('session_date', todayStr)
       .lte('session_date', weekEndStr)
       .order('session_date', { ascending: true })
   : Promise.resolve({ data: [] })
 ])

 const allSessions = sessionsRes.data || []
 const rawAtts = attRes.data || []
 const specialParts = spRes.data || []
 const allGrades = gradesRes.data || []
 const upcomingSessionsData = upcomingRes.data || []

 const currentWarnings = []

 const enriched = enrollData.map(enr => {
 const ekskul = enr.extracurriculars
 const ekskulId = ekskul?.id
 if (!ekskulId) return { ...enr, pct: 0, lastGrade: null, risk: null }

 const ekskulSessions = allSessions.filter(s => s.extracurricular_id === ekskulId)
 let pct = 0
 let risk = null

 if (ekskulSessions.length > 0) {
 const ekskulSessionIds = new Set(ekskulSessions.map(s => s.id))
 const applicableSpecialParts = specialParts.filter(sp => ekskulSessionIds.has(sp.session_id))
 const studentAttsForEkskul = rawAtts.filter(a => ekskulSessionIds.has(a.session_id))

 const validSessions = ekskulSessions.filter(s =>
 isSessionApplicableToStudent(s, student, applicableSpecialParts, studentAttsForEkskul)
 )
 const validSessionIds = new Set(validSessions.map(s => s.id))
 const studentAtts = studentAttsForEkskul.filter(a => validSessionIds.has(a.session_id))

 risk = evaluateAttendanceRisk({
 student,
 ekskul,
 studentAtts,
 validSessions
 })

 pct = risk.percentage

 if (risk.isAtRisk) {
 currentWarnings.push({
 type: risk.warningLevel === 'TEGURAN' ? 'critical' : 'warning',
 warningLevel: risk.warningLevel,
 ekskulName: ekskul.name,
 pct: risk.percentage,
 count: risk.alpha,
 consecutiveAlpha: risk.consecutiveAlpha,
 reasons: risk.warningReasons
 })
 }
 }

 const gradeData = allGrades.find(g => g.extracurricular_id === ekskulId)
 let lastGrade = null
 if (gradeData) {
 const stats = enrichGradeStats(gradeData)
 lastGrade = { ...stats, semester: gradeData.semester }
 }

 return { ...enr, pct, lastGrade, risk }
 })

 setEnrollments(enriched)
 setWarnings(currentWarnings)

 const invitedSessionIds = new Set(specialParts.map(i => i.session_id))
 const filtered = upcomingSessionsData.filter(s => {
 if (!s.is_special_training) return true
 return invitedSessionIds.has(s.id)
 }).slice(0, 5)

 setUpcomingSessions(filtered)
 } catch (err) {
 console.error('ParentDashboard error:', err)
 } finally {
 setLoading(false)
 }
 }, [studentId, selectedChild])

 const greeting = () => {
 const hour = new Date().getHours()
 if (hour < 11) return 'Selamat Pagi'
 if (hour < 15) return 'Selamat Siang'
 if (hour < 18) return 'Selamat Sore'
 return 'Selamat Malam'
 }

 const displayedEnrollments = showAll ? enrollments : enrollments.slice(0, 3)

 if (!selectedChild) {
 if (childrenLoading) {
 return (
 <div className="flex items-center justify-center py-20 text-pixel-lavender">
 <Loader2 className="w-8 h-8 animate-spin" />
 </div>
 )
 }
 return (
 <div className="space-y-6">
 <AnnouncementBanner />
 <div className="relative overflow-hidden bg-pixel-purple rounded-none p-6 text-pixel-white shadow-pixel ">
 <div className="relative z-10">
 <p className="text-violet-200 font-retro text-lg mb-1">{greeting()} 👋</p>
 <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
 Portal Orang Tua
 </h1>
 </div>
 </div>
 <div className="bg-pixel-panel rounded-none p-12 text-center border border-violet-50 shadow-pixel-sm">
 <Waves className="w-12 h-12 text-violet-200 mx-auto mb-4" />
 <p className="text-pixel-peach font-semibold mb-2">Data anak belum terhubung</p>
 <p className="text-pixel-lavender text-sm">Hubungi admin sekolah untuk menghubungkan akun Anda dengan data siswa.</p>
 </div>
 </div>
 )
 }

 return (
 <div className="space-y-6">
 <AnnouncementBanner />
 {/* Welcome Banner */}
 <div className="relative overflow-hidden bg-pixel-purple rounded-none p-6 text-pixel-white shadow-pixel ">
 <div className="absolute -right-8 -top-8 w-40 h-40 rounded-none bg-pixel-panel/10 blur-2xl"></div>
 <div className="absolute -left-8 -bottom-8 w-32 h-32 rounded-none bg-pixel-panel/10 blur-2xl"></div>
 <div className="relative z-10">
 <p className="text-violet-200 font-retro text-lg mb-1">{greeting()} 👋</p>
 <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
 Pemantauan Data: {selectedChild?.full_name?.split(' ')[0]}
 </h1>
 <p className="text-violet-200 text-sm mt-1">
 {selectedChild?.class && `Kelas ${selectedChild.class} · `}NIS: {selectedChild?.nis || '—'}
 </p>
 <div className="flex items-center gap-4 mt-4">
 <div className="bg-pixel-panel/20 rounded-none px-3 py-1.5 font-retro text-base">
 🎯 {enrollments.length} Ekskul Aktif
 </div>
 <div className="bg-pixel-panel/20 rounded-none px-3 py-1.5 font-retro text-base">
 📅 {upcomingSessions.length} Sesi Terdekat
 </div>
 </div>
 </div>
 </div>

  {/* Perlu Perhatian Section */}
  {warnings.length > 0 && !loading && (
  <div className="bg-pixel-red/10 border border-rose-500/30 rounded-none p-5 shadow-pixel-sm">
  <h2 className="text-sm font-bold text-rose-400 mb-3 flex items-center gap-2">
  <AlertTriangle className="w-4 h-4 text-pixel-red" /> Perlu Perhatian & Evaluasi
  </h2>
  <div className="space-y-2">
  {warnings.map((w, i) => (
  <div key={i} className={`flex items-start gap-3 p-3 rounded-none bg-pixel-panel/80 border-l-2 ${
    w.warningLevel === 'TEGURAN' ? 'border-l-pixel-red' : 'border-l-amber-500'
  }`}>
  <AlertCircle className={`w-5 h-5 shrink-0 mt-0.5 ${
    w.warningLevel === 'TEGURAN' ? 'text-pixel-red' : 'text-amber-500'
  }`} />
  <div className="text-xs text-pixel-white font-medium flex-1">
  <div className="flex items-center justify-between">
    <span className="font-bold text-pixel-white">{w.ekskulName}</span>
    {w.warningLevel && (
      <span className={`text-[10px] font-bold px-1.5 py-0.5 uppercase ${
        w.warningLevel === 'TEGURAN' ? 'bg-pixel-red/20 text-pixel-red border border-rose-500/30' : 'bg-amber-900/30 text-amber-400 border border-amber-500/30'
      }`}>
        {w.warningLevel}
      </span>
    )}
  </div>
  {w.reasons && w.reasons.length > 0 ? (
    <ul className="mt-1.5 text-pixel-lavender text-xs space-y-0.5">
      {w.reasons.map((r, ri) => (
        <li key={ri}>• {r}</li>
      ))}
    </ul>
  ) : (
    <p className="text-pixel-lavender mt-1">
      Kehadiran {w.pct}% (Total {w.count || 0}x Alpha).
    </p>
  )}
  </div>
  </div>
  ))}
  </div>
  </div>
  )}

 {/* Ekskul Cards */}
 <div>
 <div className="flex items-center justify-between mb-3">
 <h2 className="text-base font-bold text-pixel-white">Ekskul Anak</h2>
 {enrollments.length > 3 && (
 <button
 onClick={() => setShowAll(!showAll)}
 className="text-xs text-pixel-purple font-semibold hover:underline flex items-center gap-1"
 >
 {showAll ? 'Lebih Sedikit' : 'Lihat Semua'}
 <ChevronRight className="w-3.5 h-3.5" />
 </button>
 )}
 </div>

 {loading ? (
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 {[1,2,3].map(i => <SkeletonCard key={i} />)}
 </div>
 ) : enrollments.length === 0 ? (
 <div className="bg-pixel-panel rounded-none p-8 text-center border border-violet-50 shadow-pixel-sm">
 <Waves className="w-10 h-10 text-violet-200 mx-auto mb-3" />
 <p className="text-pixel-lavender text-sm">Anak Anda belum terdaftar di ekskul apapun.</p>
 </div>
 ) : (
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
 {displayedEnrollments.map(enr => {
 const ekskul = enr.extracurriculars
 const pct = enr.pct
 return (
 <Link
 key={enr.id}
 to={`/parent/extracurriculars/${ekskul?.id}`}
 className="block bg-pixel-panel rounded-none p-5 shadow-pixel-sm border border-violet-50 hover:brightness-110 hover:border-violet-200 group"
 >
 <div className="flex items-start justify-between mb-3">
 <div>
 <h3 className="font-bold text-pixel-white group-hover:text-violet-700 line-clamp-1">
 {ekskul?.name}
 </h3>
 <p className="text-xs text-pixel-lavender flex items-center gap-1 mt-0.5">
 <Clock className="w-3 h-3" />
 {ekskul?.schedule || 'Jadwal belum diatur'}
 </p>
 </div>
 <span className="shrink-0 ml-2">
 {pct >= 75 ? (
 <CheckCircle2 className="w-5 h-5 text-emerald-500" />
 ) : (
 <AlertCircle className="w-5 h-5 text-amber-500" />
 )}
 </span>
 </div>

 {/* Attendance bar */}
 <div className="space-y-1.5">
 <div className="flex justify-between items-center">
 <span className="text-xs text-pixel-lavender">Kehadiran Keseluruhan</span>
 <AttendanceBadge pct={pct} />
 </div>
 <div className="h-2 bg-pixel-navy rounded-none overflow-hidden border border-pixel-gray/40">
 <div
 className={`h-full rounded-none duration-500 ${progressColor(pct)}`}
 style={{ width: `${pct}%` }}
 ></div>
 </div>
 </div>

 {/* Last grade */}
 {enr.lastGrade && (
 <div className="mt-3 pt-3 border-t border-pixel-gray/30 flex items-center gap-2">
 <TrendingUp className="w-3.5 h-3.5 text-pixel-purple" />
 <span className="text-xs text-pixel-lavender">
 Nilai {enr.lastGrade.semester}:
 </span>
 <span className={`font-retro text-base ${
 enr.lastGrade.predikat === 'A' ? 'text-pixel-green' :
 enr.lastGrade.predikat === 'B' ? 'text-pixel-blue' :
 enr.lastGrade.predikat === 'C' ? 'text-pixel-orange' : 'text-pixel-red'
 }`}>
 {enr.lastGrade.avg} ({enr.lastGrade.predikat})
 </span>
 </div>
 )}
 </Link>
 )
 })}
 </div>
 )}
 </div>

 {/* Upcoming Sessions */}
 <div>
 <h2 className="text-base font-bold text-pixel-white mb-3 flex items-center gap-2">
 <CalendarDays className="w-4 h-4 text-violet-500" />
 Sesi Terdekat
 </h2>
 {loading ? (
 <div className="bg-pixel-panel rounded-none p-4 shadow-pixel-sm border border-pixel-gray/40 animate-pulse space-y-3">
 {[1,2].map(i => (
 <div key={i} className="h-12 bg-pixel-panel-light border border-pixel-gray/30 rounded-none"></div>
 ))}
 </div>
 ) : upcomingSessions.length === 0 ? (
 <div className="bg-pixel-panel rounded-none p-6 text-center border border-pixel-gray/40 shadow-pixel-sm">
 <p className="text-pixel-lavender text-sm">Tidak ada sesi latihan minggu ini.</p>
 </div>
 ) : (
 <div className="bg-pixel-panel rounded-none shadow-pixel-sm border border-pixel-gray/40 divide-y-2 divide-pixel-gray/30 overflow-hidden">
 {upcomingSessions.map(session => {
 const date = new Date(session.session_date)
 const dayName = date.toLocaleDateString('id-ID', { weekday: 'long' })
 return (
 <div key={session.id} className="flex items-center gap-4 p-4">
 <div className="w-10 h-10 rounded-none bg-violet-100 flex flex-col items-center justify-center shrink-0">
 <span className="text-xs text-pixel-purple font-bold leading-none">{date.getDate()}</span>
 <span className="text-[9px] text-pixel-purple">{date.toLocaleDateString('id-ID', { month: 'short' })}</span>
 </div>
 <div className="flex-1 min-w-0">
 <p className="font-retro text-lg text-pixel-white truncate">
 {session.extracurriculars?.name}
 </p>
 <p className="text-xs text-pixel-lavender truncate">
 {dayName} · {session.topic || 'Materi belum diatur'}
 </p>
 </div>
 </div>
 )
 })}
 </div>
 )}
 </div>
 </div>
 )
}
