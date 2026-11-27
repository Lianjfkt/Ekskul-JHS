import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuthStore } from '../../stores/authStore'
import { matchesClass } from '../../utils/classHelper'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { 
  ShieldAlert, Check, Users, Save, Info, History, Sparkles
} from 'lucide-react'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import XpFloat from '@/components/ui/XpFloat'
import StudentGradeHistoryModal from '@/components/coach/StudentGradeHistoryModal'

// Auto-hitung tahun ajaran: Juli-Des = tahun ajaran baru, Jan-Jun = tahun ajaran lama
// Didefinisikan di luar komponen agar tidak dibuat ulang setiap render.
function getDefaultAcademicYear() {
  const now = new Date()
  const year = now.getFullYear()
  return now.getMonth() >= 6 ? `${year}/${year + 1}` : `${year - 1}/${year}`
}

export default function CoachGrades() {
 const { user } = useAuthStore()
 const [loading, setLoading] = useState(false)
 const [saving, setSaving] = useState(false)
 const [errorMsg, setErrorMsg] = useState('')
 const [successMsg, setSuccessMsg] = useState('')
 const [showXp, setShowXp] = useState(false)

 // Selection States
 const [managedEkskuls, setManagedEkskuls] = useState([])
 const [selectedEkskul, setSelectedEkskul] = useState('')
 const [selectedSemester, setSelectedSemester] = useState('Pertengahan Semester Ganjil')
 const [selectedAcademicYear, setSelectedAcademicYear] = useState(getDefaultAcademicYear)

 // Data States
 const [students, setStudents] = useState([])
 
 // Grades sheet state: { [studentId]: { attitude_score: '', skill_score: '', activity_score: '', notes: '' } }
 const [gradesSheet, setGradesSheet] = useState({})
 const [selectedHistoryStudent, setSelectedHistoryStudent] = useState(null)

 useEffect(() => {
 if (user) {
 fetchEkskuls()
 }
 }, [user, fetchEkskuls])

 const fetchEkskuls = useCallback(async () => {
 if (!user?.id) return
 try {
 const { data, error } = await supabase
 .from('extracurriculars')
 .select('id, name')
 .or(`coach_id.eq.${user.id},coach_id_2.eq.${user.id},coach_id_3.eq.${user.id}`)
 if (error) throw error
 setManagedEkskuls(data || [])
 
 if (data && data.length > 0) {
 setSelectedEkskul(data[0].id)
 }
 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal memuat ekskul: ' + err.message)
 }
 }, [user?.id])

 // Reload students and existing grades when selection details change
 useEffect(() => {
 if (selectedEkskul && selectedSemester && selectedAcademicYear) {
 loadGradesData(selectedEkskul, selectedSemester, selectedAcademicYear)
 } else {
 setStudents([])
 setGradesSheet({})
 }
 }, [selectedEkskul, selectedSemester, selectedAcademicYear])

 const loadGradesData = async (ekskulId, semester, academicYear) => {
 setLoading(true)
 setErrorMsg('')
 setSuccessMsg('')
 try {
 // 1. Get all students active in the extracurricular
 const { data: enrollments, error: enErr } = await supabase
 .from('enrollments')
 .select(`
 student_id,
 student:student_id (id, nis, full_name, class)
 `)
 .eq('extracurricular_id', ekskulId)
 .eq('status', 'active')
 if (enErr) throw enErr
 
 const studentList = enrollments ? enrollments.map(e => e.student) : []

 // 1.1 Fetch sessions to calculate attendance percentage dynamically
 // Only count sessions that have been filled (isFilled = at least one attendance record)
 const { data: sessionsData } = await supabase
 .from('sessions')
 .select('id, is_special_training, target_class')
 .eq('extracurricular_id', ekskulId)

 const sessionIds = (sessionsData || []).map(s => s.id)
 let attendancesData = []
 let specialParts = []
 if (sessionIds.length > 0) {
 const [attsRes, spRes] = await Promise.all([
   supabase.from('attendances').select('student_id, status, session_id').in('session_id', sessionIds),
   supabase.from('special_session_participants').select('session_id, student_id').in('session_id', sessionIds)
 ])
 attendancesData = attsRes.data || []
 specialParts = spRes.data || []
 }

 // Sesi yang sudah terisi (ada minimal 1 attendance record)
 const filledSessionIds = new Set(
 attendancesData.map(a => a.session_id)
 )

 // Map dynamic attendance to each student object
 const enrichedStudents = studentList.map(student => {
 // Hanya hitung sesi yang valid untuk siswa ini:
 const studentValidSessions = (sessionsData || []).filter(s => {
   if (!filledSessionIds.has(s.id)) return false
   if (s.is_special_training && !specialParts.some(sp => sp.session_id === s.id && sp.student_id === student.id)) return false
    if (s.target_class && s.target_class !== 'all') {
      if (!student.class || !matchesClass(student.class, s.target_class)) return false
   }
   return true
 })

 const validSessionIds = new Set(studentValidSessions.map(s => s.id))
 const studentAtts = attendancesData.filter(
 a => a.student_id === student.id && validSessionIds.has(a.session_id)
 )
 const total = studentValidSessions.length
 const hadir = studentAtts.filter(a => a.status === 'hadir').length
 const attendancePercentage = total > 0 ? Math.round((hadir / total) * 100) : 0
 return {
 ...student,
 attendancePercentage
 }
 })
 setStudents(enrichedStudents)

 // 2. Get existing grades for this combination
 const { data: gradesData, error: gErr } = await supabase
 .from('grades')
 .select('*')
 .eq('extracurricular_id', ekskulId)
 .eq('semester', semester)
 .eq('academic_year', academicYear)
 if (gErr) throw gErr

 // Map existing records to the sheet, default empty scores
 const sheet = {}
 enrichedStudents.forEach(student => {
 const record = gradesData?.find(r => r.student_id === student.id)
 if (record) {
 sheet[student.id] = {
 attitude_score: record.attitude_score !== null ? record.attitude_score.toString() : '',
 skill_score: record.skill_score !== null ? record.skill_score.toString() : '',
 activity_score: record.activity_score !== null ? record.activity_score.toString() : '',
 notes: record.notes || ''
 }
 } else {
 sheet[student.id] = {
 attitude_score: '',
 skill_score: '',
 activity_score: '',
 notes: ''
 }
 }
 })
 setGradesSheet(sheet)

 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal memuat nilai: ' + err.message)
 } finally {
 setLoading(false)
 }
 }

 const handleScoreChange = useCallback((studentId, field, value) => {
   // Validasi skor 0 - 100 atau kosong
   if (value !== '') {
     if (!/^\d+$/.test(value)) return
     const num = parseInt(value, 10)
     if (isNaN(num) || num < 0 || num > 100) return
   }
   setGradesSheet(sheet => ({
     ...sheet,
     [studentId]: { ...sheet[studentId], [field]: value }
   }))
 }, [])

 const applyAttendanceToActivity = (studentId, attendancePercentage) => {
   handleScoreChange(studentId, 'activity_score', attendancePercentage.toString())
   toast.success('Nilai aktivitas disesuaikan dengan kehadiran (' + attendancePercentage + ')')
 }

 const handleNotesChange = useCallback((studentId, notes) => {
 setGradesSheet(sheet => ({
 ...sheet,
 [studentId]: { ...sheet[studentId], notes }
 }))
 }, [])

 const handleSaveGrades = async () => {
 if (!selectedEkskul) return
 setSaving(true)
 setErrorMsg('')
 setSuccessMsg('')

 try {
 // Upsert nilai — atomik: update jika sudah ada, insert jika baru.
 // Requires unique constraint: UNIQUE (student_id, extracurricular_id, semester, academic_year)
 const recordsToUpsert = students.map(student => {
 const sheet = gradesSheet[student.id] || {}

 // Parse score strings to integers or set to null. Note: '0' must become 0, NOT null!
 const att = sheet.attitude_score !== '' && sheet.attitude_score !== null && sheet.attitude_score !== undefined
   ? parseInt(sheet.attitude_score, 10)
   : null
 const sk = sheet.skill_score !== '' && sheet.skill_score !== null && sheet.skill_score !== undefined
   ? parseInt(sheet.skill_score, 10)
   : null
 const act = sheet.activity_score !== '' && sheet.activity_score !== null && sheet.activity_score !== undefined
   ? parseInt(sheet.activity_score, 10)
   : null

 return {
 student_id: student.id,
 extracurricular_id: selectedEkskul,
 semester: selectedSemester,
 academic_year: selectedAcademicYear,
 attitude_score: att,
 skill_score: sk,
 activity_score: act,
 notes: sheet.notes || '',
 graded_by: user.id,
 graded_at: new Date().toISOString()
 }
 })

 if (recordsToUpsert.length > 0) {
 const { error: upsertError } = await supabase
 .from('grades')
 .upsert(recordsToUpsert, { onConflict: 'student_id,extracurricular_id,semester,academic_year' })
 if (upsertError) throw upsertError
 }

 setSuccessMsg('Nilai perkembangan siswa berhasil disimpan.')
 setShowXp(true)
 soundManager.playSuccess()
 toast.success('Nilai perkembangan siswa berhasil disimpan!')
 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal menyimpan nilai: ' + err.message)
 soundManager.playError()
 toast.error('Gagal menyimpan nilai: ' + err.message)
 } finally {
 setSaving(false)
 }
 }

 return (
 <div className="space-y-6">
 {/* Alert Status */}
 {errorMsg && (
 <div className="p-4 bg-pixel-red/10 border-3 border-pixel-red rounded-none text-pixel-red text-sm flex items-start gap-3">
 <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
 <div>{errorMsg}</div>
 </div>
 )}
 {successMsg && (
 <div className="p-4 bg-pixel-green/15 border-3 border-pixel-green rounded-none text-pixel-green text-sm flex items-start gap-3">
 <Check className="w-5 h-5 flex-shrink-0 mt-0.5" />
 <div>{successMsg}</div>
 </div>
 )}

 {/* Header Panel */}
 <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-pixel-panel p-6 rounded-none border border-pixel-gray/30 shadow-pixel-sm">
 <div>
 <h1 className="font-pixel text-xs pixel-text-shadow leading-loose text-pixel-white">Penilaian Perkembangan Siswa</h1>
 <p className="text-pixel-lavender text-sm">Input nilai sikap, keterampilan, dan aktivitas siswa binaan Anda per semester.</p>
 </div>
 {selectedEkskul && students.length > 0 && (
 <div className="relative w-full sm:w-auto">
   <XpFloat text="+20 XP Nilai Tersimpan!" show={showXp} onComplete={() => setShowXp(false)} className="-top-8 right-0" />
   <Button onClick={handleSaveGrades} disabled={saving} className="gap-2 w-full sm:w-auto">
     <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Nilai'}
   </Button>
 </div>
 )}
 </div>

 {/* Selector Filters */}
 <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-pixel-panel p-6 rounded-none border border-pixel-gray/30 shadow-pixel-sm">
 <div className="space-y-1.5">
 <Label htmlFor="e_select">Pilih Ekstrakurikuler</Label>
 <select
 id="e_select"
 value={selectedEkskul}
 onChange={(e) => setSelectedEkskul(e.target.value)}
 className="flex h-11 w-full rounded-none border border-input bg-pixel-panel px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 {managedEkskuls.map(e => (
 <option key={e.id} value={e.id}>{e.name}</option>
 ))}
 </select>
 </div>

 <div className="space-y-1.5">
 <Label htmlFor="sem_select">Sesi Penilaian</Label>
 <select
 id="sem_select"
 value={selectedSemester}
 onChange={(e) => setSelectedSemester(e.target.value)}
 className="flex h-11 w-full rounded-none border border-input bg-pixel-panel px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <option value="Pertengahan Semester Ganjil">Pertengahan Semester Ganjil</option>
 <option value="Akhir Semester Ganjil">Akhir Semester Ganjil</option>
 <option value="Pertengahan Semester Genap">Pertengahan Semester Genap</option>
 <option value="Akhir Semester Genap">Akhir Semester Genap</option>
 </select>
 </div>

 <div className="space-y-1.5">
 <Label htmlFor="ta_select">Tahun Ajaran</Label>
 <Input
 id="ta_select"
 value={selectedAcademicYear}
 onChange={(e) => setSelectedAcademicYear(e.target.value)}
 placeholder="Contoh: 2026/2027"
 className="h-11 rounded-none"
 />
 </div>
 </div>

 {/* Grades Input Table */}
 {selectedEkskul ? (
 loading ? (
 <div className="p-8 text-center text-pixel-lavender font-medium">Memuat data nilai siswa...</div>
 ) : students.length === 0 ? (
 <div className="p-8 text-center text-pixel-lavender bg-pixel-panel rounded-none border border-pixel-gray/30 shadow-pixel-sm flex flex-col items-center gap-2">
 <Users className="w-10 h-10 text-pixel-peach" />
 <span>Belum ada siswa yang mendaftar di ekskul ini.</span>
 </div>
 ) : (
 <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
 <CardContent className="p-0">
 {/* Mobile scroll hint */}
 <div className="sm:hidden flex items-center justify-center gap-2 px-3 py-1.5 bg-pixel-navy/80 border-b border-pixel-gray/30 text-pixel-lavender">
 <span className="font-pixel text-[7px] text-pixel-yellow animate-pixel-blink">◀</span>
 <span className="font-retro text-sm tracking-wider">GESER TABEL</span>
 <span className="font-pixel text-[7px] text-pixel-yellow animate-pixel-blink">▶</span>
 </div>
 <div className="overflow-x-auto">
 <table className="w-full text-left border-collapse">
 <thead>
 <tr className="bg-pixel-navy border-b border-pixel-gray/30 font-retro text-base text-pixel-lavender uppercase tracking-wider">
 <th className="px-6 py-4">Nama Siswa</th>
 <th className="px-6 py-4 w-12 text-center">Kelas</th>
 <th className="px-4 py-4 w-24 text-center">Absensi</th>
 <th className="px-4 py-4 w-28 text-center">Nilai Sikap</th>
 <th className="px-4 py-4 w-28 text-center">Nilai Keterampilan</th>
 <th className="px-4 py-4 w-36 text-center">Nilai Aktivitas</th>
 <th className="px-6 py-4 min-w-[200px]">Catatan / Rekomendasi Pelatih</th>
 <th className="px-4 py-4 w-28 text-center">Aksi</th>
 </tr>
 </thead>
 <tbody className="divide-y-2 divide-pixel-gray/30 text-sm text-pixel-peach">
 {students.map(student => {
 const studentGr = gradesSheet[student.id] || { attitude_score: '', skill_score: '', activity_score: '', notes: '' }
 return (
 <tr key={student.id} className="pixel-table-row hover:bg-pixel-navy/40">
 <td className="px-6 py-4 font-semibold text-pixel-white">
 <span className="block">{student.full_name}</span>
 <span className="text-xs text-pixel-lavender font-mono">NIS: {student.nis}</span>
 </td>
 <td className="px-6 py-4 text-center">
 <span className="px-2.5 py-1 font-retro text-base bg-slate-100 text-pixel-black rounded-none">{student.class}</span>
 </td>
 <td className="px-4 py-4 text-center font-bold font-mono text-pixel-peach">
 {student.attendancePercentage}%
 </td>
 <td className="px-4 py-4">
 <Input
 type="text"
 value={studentGr.attitude_score}
 onChange={(e) => handleScoreChange(student.id, 'attitude_score', e.target.value)}
 placeholder="0-100"
 className="text-center font-mono font-bold text-pixel-white"
 />
 </td>
 <td className="px-4 py-4">
 <Input
 type="text"
 value={studentGr.skill_score}
 onChange={(e) => handleScoreChange(student.id, 'skill_score', e.target.value)}
 placeholder="0-100"
 className="text-center font-mono font-bold text-pixel-white"
 />
 </td>
 <td className="px-4 py-4">
 <div className="flex items-center gap-1.5">
 <Input
 type="text"
 value={studentGr.activity_score}
 onChange={(e) => handleScoreChange(student.id, 'activity_score', e.target.value)}
 placeholder="0-100"
 className="text-center font-mono font-bold text-pixel-white"
 />
 <Button
 type="button"
 variant="outline"
 size="icon"
 onClick={() => applyAttendanceToActivity(student.id, student.attendancePercentage)}
 className="h-10 w-10 shrink-0 border-pixel-gray/40 hover:bg-pixel-yellow/20 text-pixel-yellow hover:text-pixel-white transition-colors"
 title={`Salin Absensi (${student.attendancePercentage}%) ke Aktivitas`}
 >
 <Sparkles className="w-4 h-4" />
 </Button>
 </div>
 </td>
 <td className="px-6 py-4">
 <Input
 type="text"
 placeholder="Rekomendasi / catatan perkembangan..."
 value={studentGr.notes}
 onChange={(e) => handleNotesChange(student.id, e.target.value)}
 className="w-full"
 />
 </td>
 <td className="px-4 py-4 text-center">
 <Button
 variant="outline"
 size="sm"
 onClick={() => setSelectedHistoryStudent(student)}
 className="gap-1 text-xs"
 title="Lihat Rekam Jejak & Riwayat Nilai"
 >
 <History className="w-3.5 h-3.5 text-pixel-peach" />
 Riwayat
 </Button>
 </td>
 </tr>
 )
 })}
 </tbody>
 </table>
 </div>
 </CardContent>
 </Card>
 )
 ) : (
 <div className="p-8 text-center text-pixel-lavender bg-pixel-panel rounded-none border border-pixel-gray/30 shadow-pixel-sm flex flex-col items-center gap-2">
 <Info className="w-8 h-8 text-pixel-peach" />
 <span>Silakan hubungi admin untuk mendaftarkan Anda ke ekstrakurikuler terlebih dahulu.</span>
 </div>
 )}

 {/* Modal Riwayat Nilai Siswa */}
 <StudentGradeHistoryModal
   isOpen={!!selectedHistoryStudent}
   onClose={() => setSelectedHistoryStudent(null)}
   student={selectedHistoryStudent}
   extracurricularId={selectedEkskul}
   extracurricularName={managedEkskuls.find(e => e.id === selectedEkskul)?.name || ''}
 />
 </div>
 )
}
