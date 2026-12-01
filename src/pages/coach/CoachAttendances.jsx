import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuthStore } from '../../stores/authStore'
import { matchesClass } from '../../utils/classHelper'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { 
 ShieldAlert, Check, 
 Users, Save, Info, CheckCheck
} from 'lucide-react'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import XpFloat from '@/components/ui/XpFloat'
import { cn } from '@/lib/utils'
import { SmartToolbar } from '@/components/ui/SmartToolbar'
import { StickyTable } from '@/components/ui/StickyTable'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { fetchAllPaginated } from '../../utils/supabaseHelper'

export default function CoachAttendances() {
 const { user } = useAuthStore()
 const [loading, setLoading] = useState(false)
 const [saving, setSaving] = useState(false)
 const [errorMsg, setErrorMsg] = useState('')
 const [successMsg, setSuccessMsg] = useState('')

 // Data States
 const [managedEkskuls, setManagedEkskuls] = useState([])
 const [sessions, setSessions] = useState([])
 const [students, setStudents] = useState([])
 
 // Selection States
 const [selectedEkskul, setSelectedEkskul] = useState('')
 const [selectedSession, setSelectedSession] = useState('')

 const [attendanceSheet, setAttendanceSheet] = useState({})
 const [searchTerm, setSearchTerm] = useState('')
 const [filterStatus, setFilterStatus] = useState('')
 const [showXp, setShowXp] = useState(false)

 const handleMarkAllPresent = () => {
   if (students.length === 0) return
   const updated = { ...attendanceSheet }
   students.forEach(st => {
     updated[st.id] = {
       status: 'hadir',
       notes: updated[st.id]?.notes || ''
     }
   })
   setAttendanceSheet(updated)
   soundManager.playCoin()
   toast.success(`Semua ${students.length} siswa ditandai Hadir!`, 'Cepat & Praktis')
 }

 useEffect(() => {
 if (user) {
 fetchEkskuls()
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [user])

 // Fetch managed extracurriculars
 const fetchEkskuls = async () => {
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
 }

 // Fetch sessions when selected extracurricular changes
 useEffect(() => {
 if (selectedEkskul) {
 fetchSessions(selectedEkskul)
 } else {
 setSessions([])
 setSelectedSession('')
 }
 }, [selectedEkskul])

 const fetchSessions = async (ekskulId) => {
 try {
 const { data, error } = await supabase
 .from('sessions')
 .select('id, session_date, topic, is_special_training, event_name, target_class')
 .eq('extracurricular_id', ekskulId)
 .order('session_date', { ascending: false })
 if (error) throw error
 setSessions(data || [])
 
 if (data && data.length > 0) {
 setSelectedSession(data[0].id)
 } else {
 setSelectedSession('')
 }
 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal memuat sesi: ' + err.message)
 }
 }

 // Load students and their existing attendance when session changes
 useEffect(() => {
 if (selectedEkskul && selectedSession) {
 setSearchTerm('')
 loadAttendanceData(selectedEkskul, selectedSession)
 } else {
 setStudents([])
 setAttendanceSheet({})
 setSearchTerm('')
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [selectedEkskul, selectedSession])

 const loadAttendanceData = async (ekskulId, sessionId) => {
 setLoading(true)
 setErrorMsg('')
 setSuccessMsg('')
 try {
 // Check if session is special
 const sessionObj = sessions.find(s => s.id === sessionId)
 let studentList = []

 if (sessionObj && sessionObj.is_special_training) {
   // 1a. Get ONLY students invited to this special training
   const specialParticipants = await fetchAllPaginated((from, to) =>
     supabase
       .from('special_session_participants')
       .select(`
         student_id,
         student:student_id (id, nis, full_name, class)
       `)
       .eq('session_id', sessionId)
       .range(from, to)
   )
   studentList = specialParticipants ? specialParticipants.map(sp => sp.student) : []
 } else {
   // 1b. Get all students active in the extracurricular
   const enrollments = await fetchAllPaginated((from, to) =>
     supabase
       .from('enrollments')
       .select(`
         student_id,
         student:student_id (id, nis, full_name, class)
       `)
       .eq('extracurricular_id', ekskulId)
       .eq('status', 'active')
       .range(from, to)
   )
   studentList = enrollments ? enrollments.map(e => e.student) : []

   // Filter students by target_class if specified
   if (sessionObj && sessionObj.target_class && sessionObj.target_class !== 'all') {
     studentList = studentList.filter(student => 
       student && student.class && matchesClass(student.class, sessionObj.target_class)
     )
   }
 }
 
 setStudents(studentList)

 // 2. Get existing attendance for this session
 const { data: attendanceRecords, error: attErr } = await supabase
 .from('attendances')
 .select('*')
 .eq('session_id', sessionId)
 .range(0, 9999)
 if (attErr) throw attErr

 // Map existing records to the sheet, default other students to 'hadir'
 const sheet = {}
 studentList.forEach(student => {
 const record = attendanceRecords?.find(r => r.student_id === student.id)
 if (record) {
 sheet[student.id] = {
 status: record.status,
 notes: record.notes || ''
 }
 } else {
 sheet[student.id] = {
 status: 'hadir',
 notes: ''
 }
 }
 })
 setAttendanceSheet(sheet)

 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal memuat absensi: ' + err.message)
 } finally {
 setLoading(false)
 }
 }

 const handleStatusChange = (studentId, status) => {
 setAttendanceSheet(sheet => ({
 ...sheet,
 [studentId]: {
 ...sheet[studentId],
 status
 }
 }))
 }

 const handleNotesChange = (studentId, notes) => {
 setAttendanceSheet(sheet => ({
 ...sheet,
 [studentId]: {
 ...sheet[studentId],
 notes
 }
 }))
 }

 const handleSaveAttendance = async () => {
 if (!selectedSession) return
 setSaving(true)
 setErrorMsg('')
 setSuccessMsg('')

 try {
  // Upsert attendance records — atomically update existing or insert new.
  // Relies on unique constraint: unique_session_student_attendance (session_id, student_id)
  const recordsToUpsert = students.map(student => ({
  session_id: selectedSession,
  student_id: student.id,
  status: attendanceSheet[student.id]?.status || 'hadir',
  notes: attendanceSheet[student.id]?.notes || '',
  recorded_at: new Date().toISOString()
  }))

  if (recordsToUpsert.length > 0) {
  const { error: upsertError } = await supabase
   .from('attendances')
   .upsert(recordsToUpsert, { onConflict: 'session_id,student_id' })
  if (upsertError) throw upsertError
  }

  // Fix bug tracking pengisian: selalu tandai sesi sebagai sudah diisi absensi,
  // terlepas dari jumlah siswa (fix untuk ekskul tanpa enrollment aktif).
  const { error: flagError } = await supabase
   .from('sessions')
   .update({
    attendance_submitted: true,
    attendance_submitted_at: new Date().toISOString()
   })
   .eq('id', selectedSession)
  if (flagError) throw flagError

  setSuccessMsg('Absensi berhasil disimpan.')
  setShowXp(true)
  soundManager.playSuccess()
  toast.success('Absensi berhasil disimpan dan disinkronkan!')
 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal menyimpan absensi: ' + err.message)
 soundManager.playError()
 toast.error('Gagal menyimpan absensi: ' + err.message)
 } finally {
 setSaving(false)
 }
 }

 // Count attendance stats for current selection
 const stats = students.reduce((acc, student) => {
 const status = attendanceSheet[student.id]?.status || 'hadir'
 acc[status] = (acc[status] || 0) + 1
 return acc
 }, { hadir: 0, izin: 0, alpha: 0 })

 const filteredStudents = students.filter(student => {
    const matchText = student.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.class?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchStatus = !filterStatus || (attendanceSheet[student.id]?.status || 'hadir') === filterStatus
    return matchText && matchStatus
  })

 const {
    visibleItems,
    visibleCount,
    totalCount,
    hasMore,
    loadMore,
    showAll,
    sentinelRef
  } = useInfiniteScroll(filteredStudents, {
    pageSize: 30,
    resetDeps: [selectedSession, searchTerm, filterStatus]
  })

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
 <h1 className="font-pixel text-xs pixel-text-shadow leading-loose text-pixel-white">Pencatatan Kehadiran Siswa</h1>
 <p className="text-pixel-lavender text-sm">Pilih kelas ekskul dan sesi latihan, kemudian tandai status kehadiran setiap siswa.</p>
 </div>
 {selectedSession && students.length > 0 && (
 <div className="relative flex items-center gap-2 w-full sm:w-auto">
   <XpFloat text="+15 XP Absensi Disimpan!" show={showXp} onComplete={() => setShowXp(false)} className="-top-8 right-0" />
   <Button 
     type="button"
     variant="outline"
     size="sm"
     onClick={handleMarkAllPresent}
     className="border-pixel-green/60 text-pixel-green hover:bg-pixel-green/20 hover:border-pixel-green"
     title="Tandai seluruh siswa dengan status Hadir sekaligus"
   >
     <CheckCheck className="w-4 h-4 mr-1.5" />
     <span className="hidden md:inline">Semua Hadir</span>
   </Button>
   <Button onClick={handleSaveAttendance} disabled={saving} className="gap-2 w-full sm:w-auto">
     <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Absensi'}
   </Button>
 </div>
 )}
 </div>

 {/* Selector Area */}
 <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-pixel-panel p-6 rounded-none border border-pixel-gray/30 shadow-pixel-sm">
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
 <Label htmlFor="s_select">Pilih Sesi Latihan</Label>
 <select
 id="s_select"
 value={selectedSession}
 onChange={(e) => setSelectedSession(e.target.value)}
 disabled={sessions.length === 0}
 className="flex h-11 w-full rounded-none border border-input bg-pixel-panel px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-pixel-navy disabled:text-pixel-lavender"
 >
 {sessions.length === 0 ? (
 <option value="">-- Tidak ada sesi ditemukan --</option>
 ) : (
 sessions.map(s => {
    const targetLabel = s.target_class && s.target_class !== 'all' ? `[Kelas ${s.target_class}]` : '[Semua Kelas]';
    return (
      <option key={s.id} value={s.id}>
        {new Date(s.session_date).toLocaleDateString('id-ID')} - {targetLabel} {s.is_special_training ? `[KHUSUS] ${s.event_name}` : s.topic || 'Sesi Umum'}
      </option>
    )
  })
 )}
 </select>
 </div>
 </div>

 {/* Summary Stats */}
 {selectedSession && students.length > 0 && (
 <div className="grid grid-cols-3 gap-4">
 <div className="p-4 rounded-none bg-pixel-green/10 border border-pixel-green/30 text-center">
 <span className="font-retro text-sm text-pixel-green uppercase">Hadir</span>
 <h4 className="text-2xl font-extrabold text-pixel-green mt-1">{stats.hadir}</h4>
 </div>
 <div className="p-4 rounded-none bg-pixel-yellow/10 border border-pixel-yellow/30 text-center">
 <span className="font-retro text-sm text-pixel-orange uppercase">Izin</span>
 <h4 className="text-2xl font-extrabold text-pixel-yellow mt-1">{stats.izin}</h4>
 </div>
 <div className="p-4 rounded-none bg-pixel-red/10 border border-pixel-red/30 text-center">
 <span className="font-retro text-sm text-pixel-red uppercase">Alpha</span>
 <h4 className="text-2xl font-extrabold text-pixel-red mt-1">{stats.alpha}</h4>
 </div>
 </div>
 )}

 {/* Attendance Form */}
 {selectedSession ? (
 loading ? (
 <div className="p-8 text-center text-pixel-lavender font-medium">Memuat absensi siswa...</div>
 ) : students.length === 0 ? (
 <div className="p-8 text-center text-pixel-lavender bg-pixel-panel rounded-none border border-pixel-gray/30 shadow-pixel-sm flex flex-col items-center gap-2">
 <Users className="w-10 h-10 text-pixel-peach" />
 <span>Belum ada siswa yang mendaftar di ekskul ini atau terpilih di sesi ini.</span>
 </div>
 ) : (
 <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
      <SmartToolbar
        searchQuery={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Cari nama atau kelas siswa..."
        filteredCount={filteredStudents.length}
        totalCount={students.length}
        activeFilters={filterStatus ? [{
          key: 'status',
          label: 'Status',
          value: filterStatus.toUpperCase(),
          onRemove: () => setFilterStatus('')
        }] : []}
        onResetFilters={() => { setSearchTerm(''); setFilterStatus('') }}
        filters={
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            aria-label="Filter status kehadiran"
            className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="">Semua Status</option>
            <option value="hadir">Hadir</option>
            <option value="izin">Izin</option>
            <option value="alpha">Alpha</option>
          </select>
        }
      />
 <CardContent className="p-0">
 <StickyTable
   maxHeightClass="max-h-[calc(100vh-420px)] min-h-[280px]"
   visibleCount={visibleCount}
   totalCount={totalCount}
   hasMore={hasMore}
   onLoadMore={loadMore}
   onShowAll={showAll}
   sentinelRef={sentinelRef}
 >
 <table className="w-full text-left border-collapse">
 <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
 <tr className="border-b border-pixel-gray/30 font-retro text-base text-pixel-lavender uppercase tracking-wider">
 <th className="px-6 py-4 w-1/4">NIS</th>
 <th className="px-6 py-4 w-1/4">Nama Siswa</th>
 <th className="px-6 py-4 w-1/12">Kelas</th>
 <th className="px-6 py-4 w-1/4 text-center">Kehadiran</th>
 <th className="px-6 py-4 w-1/4">Catatan</th>
 </tr>
 </thead>
 <tbody className="divide-y-2 divide-pixel-gray/30 text-sm text-pixel-peach">
 {filteredStudents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-pixel-lavender">
                  Tidak ada siswa yang cocok dengan pencarian "{searchTerm}"
                </td>
              </tr>
            ) : (
              visibleItems.map(student => {
 const studentAtt = attendanceSheet[student.id] || { status: 'hadir', notes: '' }
 return (
 <tr key={student.id} className="pixel-table-row hover:bg-pixel-navy/40">
 <td className="px-6 py-4 font-mono text-pixel-lavender">{student.nis}</td>
 <td className="px-6 py-4 font-semibold text-pixel-white">{student.full_name}</td>
 <td className="px-6 py-4">
 <span className="px-2.5 py-1 font-retro text-base bg-pixel-navy border border-pixel-gray text-pixel-white rounded-none">{student.class}</span>
 </td>
 <td className="px-6 py-4">
 <div className="flex justify-center">
   <div className="inline-flex border-2 border-pixel-gray bg-pixel-navy p-0.5 shadow-pixel-sm">
     {[
       { key: 'hadir', label: 'Hadir', activeClass: 'bg-pixel-green text-pixel-navy font-bold' },
       { key: 'izin', label: 'Izin', activeClass: 'bg-pixel-orange text-pixel-navy font-bold' },
       { key: 'alpha', label: 'Alpha', activeClass: 'bg-pixel-red text-pixel-white font-bold' }
     ].map(({ key, label, activeClass }) => {
       const isActive = studentAtt.status === key
       return (
         <button
           key={key}
           type="button"
           onClick={() => {
             soundManager.playBlip()
             handleStatusChange(student.id, key)
           }}
           className={cn(
             "px-2.5 py-1 text-xs font-retro uppercase tracking-wider active:translate-x-0.5 active:translate-y-0.5 transition-colors",
             isActive
               ? cn(activeClass, "shadow-pixel-sm")
               : "text-pixel-lavender hover:text-pixel-white hover:bg-pixel-panel"
           )}
         >
           {label}
         </button>
       )
     })}
   </div>
 </div>
 </td>
 <td className="px-6 py-4">
 <Input
 type="text"
 placeholder="Catatan (opsional)"
 value={studentAtt.notes}
 onChange={(e) => handleNotesChange(student.id, e.target.value)}
 className="h-9 text-xs"
 />
 </td>
 </tr>
 )
 })
 )}
 </tbody>
 </table>
 </StickyTable>
 </CardContent>
 </Card>
 )
 ) : (
 <div className="p-8 text-center text-pixel-lavender bg-pixel-panel rounded-none border border-pixel-gray/30 shadow-pixel-sm flex flex-col items-center gap-2">
 <Info className="w-8 h-8 text-pixel-peach" />
 <span>Buat sesi latihan terlebih dahulu pada menu "Jadwal Sesi" sebelum menginput kehadiran.</span>
 </div>
 )}
 </div>
 )
}
