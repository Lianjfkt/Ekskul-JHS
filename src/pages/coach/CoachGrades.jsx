import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuthStore } from '../../stores/authStore'
import { matchesClass } from '../../utils/classHelper'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ShieldAlert, Check, Users, Save, Info, Sparkles, Eraser
} from 'lucide-react'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import XpFloat from '@/components/ui/XpFloat'
import { SmartToolbar } from '@/components/ui/SmartToolbar'
import { StickyTable } from '@/components/ui/StickyTable'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { useRowSelection } from '@/hooks/useRowSelection'
import {
  enrichGradeStats,
  getDefaultAcademicYear,
  getDefaultGradeSemester,
  getAcademicYearDateRange,
  isValidGradeScoreInput,
  isScale1To10Score,
  hasScale1To10Score,
  convertGradeScale1To10,
} from '../../utils/gradeUtils'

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
 const [selectedSemester, setSelectedSemester] = useState(getDefaultGradeSemester)
 const [selectedAcademicYear, setSelectedAcademicYear] = useState(getDefaultAcademicYear)

 // Data States
 const [students, setStudents] = useState([])
 const [existingGradeStudentIds, setExistingGradeStudentIds] = useState(() => new Set())
 
  // Grades sheet state: { [studentId]: { attitude_score: '', skill_score: '', activity_score: '', notes: '' } }
  const [gradesSheet, setGradesSheet] = useState({})

  // Smart Toolbar & Bulk Action states
  const [searchQuery, setSearchQuery] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterGraded, setFilterGraded] = useState('') // '' | 'graded' | 'ungraded'
  const [bulkScoreValue, setBulkScoreValue] = useState('')

 useEffect(() => {
 if (user) {
 fetchEkskuls()
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [user])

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
 // 1. Get all students active in the extracurricular (deduplicated by student_id)
 const { data: enrollments, error: enErr } = await supabase
 .from('enrollments')
 .select(`
 student_id,
 academic_year,
 student:student_id (id, nis, full_name, class)
 `)
 .eq('extracurricular_id', ekskulId)
 .eq('status', 'active')
 if (enErr) throw enErr
 
 const studentMap = new Map()
 ;(enrollments || []).forEach((e) => {
   if (!e.student?.id) return
   const existing = studentMap.get(e.student.id)
   if (!existing || e.academic_year === academicYear) {
     studentMap.set(e.student.id, e.student)
   }
 })
 const studentList = Array.from(studentMap.values())

 // 1.1 Fetch sessions within academic year to calculate attendance percentage dynamically
 // Only count sessions that have been filled (isFilled = at least one attendance record)
 let sessionsQuery = supabase
 .from('sessions')
 .select('id, is_special_training, target_class')
 .eq('extracurricular_id', ekskulId)
 const dateRange = getAcademicYearDateRange(academicYear)
 if (dateRange) {
   sessionsQuery = sessionsQuery
     .gte('session_date', dateRange.startDate)
     .lte('session_date', dateRange.endDate)
 }
 const { data: sessionsData } = await sessionsQuery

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
 const loadedIds = new Set()
 enrichedStudents.forEach(student => {
 const record = gradesData?.find(r => r.student_id === student.id)
 if (record) {
 loadedIds.add(student.id)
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
 setExistingGradeStudentIds(loadedIds)
 setGradesSheet(sheet)

 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal memuat nilai: ' + err.message)
 } finally {
 setLoading(false)
 }
 }

 const handleScoreChange = useCallback((studentId, field, value) => {
  // Client-side score validation: hanya digit bulat 0-100 atau kosong
  if (!isValidGradeScoreInput(value)) return
  setGradesSheet(sheet => ({
   ...sheet,
   [studentId]: { ...sheet[studentId], [field]: value }
  }))
 }, [])

 const handleScoreBlur = useCallback((value) => {
  if (isScale1To10Score(value)) {
   toast.warning(
    `Nilai "${value}" terdeteksi skala 1–10. Gunakan standar 0–100 (contoh: ${Number(value) * 10}, bukan ${value}).`
   )
  }
 }, [])

  const handleNotesChange = useCallback((studentId, notes) => {
    setGradesSheet(sheet => ({
      ...sheet,
      [studentId]: { ...sheet[studentId], notes }
    }))
  }, [])

  // Bulk grade helpers
  const handleBulkSetScore = (field) => {
    if (!isValidGradeScoreInput(bulkScoreValue) || bulkScoreValue === '') {
      toast.warning('Masukkan nilai valid antara 0 - 100')
      return
    }
    const num = parseInt(bulkScoreValue, 10)
    if (isNaN(num) || num < 0 || num > 100) {
      toast.warning('Masukkan nilai valid antara 0 - 100')
      return
    }
    if (isScale1To10Score(num)) {
      toast.error(
        `Nilai ${num} menggunakan skala 1–10. Standar penilaian wajib 0–100 (contoh: ${num * 10}).`
      )
      return
    }
    const ids = Array.from(selectedIds)
    setGradesSheet((sheet) => {
      const next = { ...sheet }
      ids.forEach((id) => {
        next[id] = { ...(next[id] || {}), [field]: num.toString() }
      })
      return next
    })
    toast.success(`Nilai diterapkan ke ${ids.length} siswa terpilih`)
  }

  const handleBulkFillFromAttendance = () => {
    const ids = Array.from(selectedIds)
    let hasLowPct = false
    setGradesSheet((sheet) => {
      const next = { ...sheet }
      students.forEach((st) => {
        if (ids.includes(st.id)) {
          const pct = st.attendancePercentage ?? 0
          if (isScale1To10Score(pct)) hasLowPct = true
          next[st.id] = {
            ...(next[st.id] || {}),
            activity_score: String(pct),
          }
        }
      })
      return next
    })
    if (hasLowPct) {
      toast.warning(`Nilai aktivitas diisi untuk ${ids.length} siswa. Catatan: nilai 1–10% terdeteksi skala 1–10, sesuaikan sebelum menyimpan.`)
    } else {
      toast.success(`Nilai aktivitas diisi dari absensi untuk ${ids.length} siswa`)
    }
  }

  const handleBulkClearScores = () => {
    const ids = Array.from(selectedIds)
    setGradesSheet((sheet) => {
      const next = { ...sheet }
      ids.forEach((id) => {
        next[id] = {
          ...(next[id] || {}),
          attitude_score: '',
          skill_score: '',
          activity_score: '',
        }
      })
      return next
    })
    toast.info(`Nilai dikosongkan untuk ${ids.length} siswa`)
  }

  const availableClasses = useMemo(
    () => Array.from(new Set(students.map((s) => s.class).filter(Boolean))).sort(),
    [students]
  )

  const filteredStudents = useMemo(() => {
    const q = searchQuery.toLowerCase()
    return students.filter((st) => {
      const matchSearch =
        !q ||
        st.full_name?.toLowerCase().includes(q) ||
        st.nis?.includes(searchQuery) ||
        st.class?.toLowerCase().includes(q)
      const matchClass = !filterClass || st.class === filterClass

      const gr = gradesSheet[st.id] || {}
      const isGraded = Boolean(gr.attitude_score || gr.skill_score || gr.activity_score)
      const matchGraded =
        !filterGraded ||
        (filterGraded === 'graded' && isGraded) ||
        (filterGraded === 'ungraded' && !isGraded)

      return matchSearch && matchClass && matchGraded
    })
  }, [students, searchQuery, filterClass, filterGraded, gradesSheet])

  const {
    visibleItems: visibleStudents,
    visibleCount,
    totalCount,
    hasMore,
    loadMore,
    showAll,
    sentinelRef,
  } = useInfiniteScroll(filteredStudents, {
    pageSize: 30,
    resetDeps: [selectedEkskul, searchQuery, filterClass, filterGraded],
  })

  const {
    selectedIds,
    selectedCount,
    isAllSelected,
    toggleRow,
    toggleAll,
    clearSelection,
    isSelected,
  } = useRowSelection(filteredStudents, (s) => s.id, [selectedEkskul, searchQuery, filterClass, filterGraded])

  const activeFilters = useMemo(() => {
    const chips = []
    if (filterClass) {
      chips.push({ key: 'class', label: 'Kelas', value: filterClass, onRemove: () => setFilterClass('') })
    }
    if (filterGraded) {
      chips.push({
        key: 'graded',
        label: 'Status',
        value: filterGraded === 'graded' ? 'Sudah Dinilai' : 'Belum Dinilai',
        onRemove: () => setFilterGraded(''),
      })
    }
    return chips
  }, [filterClass, filterGraded])

  const scale1To10Students = useMemo(() => {
    return students.filter((st) => hasScale1To10Score(gradesSheet[st.id]))
  }, [students, gradesSheet])

  const handleConvertSheetScale1To10 = () => {
    setGradesSheet((sheet) => {
      const next = { ...sheet }
      students.forEach((st) => {
        const cur = next[st.id]
        if (!cur || !hasScale1To10Score(cur)) return
        const converted = convertGradeScale1To10(cur)
        next[st.id] = {
          ...cur,
          attitude_score: converted.attitude_score !== null ? String(converted.attitude_score) : '',
          skill_score: converted.skill_score !== null ? String(converted.skill_score) : '',
          activity_score: converted.activity_score !== null ? String(converted.activity_score) : '',
        }
      })
      return next
    })
    setErrorMsg('')
    soundManager.playSuccess?.()
    toast.success('Semua nilai berskala 1–10 berhasil dikonversi ke skala 10–100 (×10).')
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setFilterClass('')
    setFilterGraded('')
  }

 const handleSaveGrades = async () => {
 if (!selectedEkskul) return
 setSaving(true)
 setErrorMsg('')
 setSuccessMsg('')

 try {
 // Upsert nilai — atomik: update jika sudah ada, insert jika baru.
 // Skip siswa yang belum diisi nilainya sama sekali (kecuali sudah punya record sebelumnya).
 const recordsToUpsert = students
 .map(student => {
 const sheet = gradesSheet[student.id] || {}

 const att = sheet.attitude_score !== '' ? parseInt(sheet.attitude_score, 10) : null
 const sk = sheet.skill_score !== '' ? parseInt(sheet.skill_score, 10) : null
 const act = sheet.activity_score !== '' ? parseInt(sheet.activity_score, 10) : null
 const notes = (sheet.notes || '').trim()

 const hasContent = att !== null || sk !== null || act !== null || notes !== ''
 if (!hasContent && !existingGradeStudentIds.has(student.id)) {
   return null
 }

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
 .filter(Boolean)

 if (recordsToUpsert.length === 0) {
 toast.info('Belum ada nilai yang diisi untuk disimpan.')
 return
 }

 const invalidScaleRecords = recordsToUpsert.filter((r) => hasScale1To10Score(r))
 if (invalidScaleRecords.length > 0) {
  const sampleNames = invalidScaleRecords
   .slice(0, 3)
   .map((r) => students.find((s) => s.id === r.student_id)?.full_name || 'Siswa')
   .join(', ')
  const extra = invalidScaleRecords.length > 3 ? ` (+${invalidScaleRecords.length - 3} lainnya)` : ''
  const msg = `Tidak dapat menyimpan! Ditemukan ${invalidScaleRecords.length} siswa dengan nilai berskala 1–10 (${sampleNames}${extra}). Standar penilaian wajib menggunakan skala 0–100 (contoh: 80, bukan 8).`
  setErrorMsg(msg)
  soundManager.playError()
  toast.error(msg)
  return
 }

 const { error: upsertError } = await supabase
 .from('grades')
 .upsert(recordsToUpsert, { onConflict: 'student_id,extracurricular_id,semester,academic_year' })
 if (upsertError) throw upsertError

 setExistingGradeStudentIds((prev) => {
   const next = new Set(prev)
   recordsToUpsert.forEach((r) => next.add(r.student_id))
   return next
 })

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
          <div className="space-y-4">
            {/* Panduan Kriteria Penilaian */}
            <div className="p-3.5 bg-pixel-blue/10 border border-pixel-blue/40 text-xs text-pixel-lavender flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-pixel-blue shrink-0" />
                <span>
                  <span className="font-bold text-pixel-white">Kriteria Penilaian (Skala 0–100):</span>{' '}
                  A ≥ 90 • B ≥ 75 • C ≥ 60 • D &lt; 60. <span className="text-amber-300 font-semibold">Jangan gunakan skala 1–10</span> (isi <span className="font-mono text-pixel-white">80</span>, bukan <span className="font-mono text-pixel-white">8</span>).
                </span>
              </div>
            </div>

            {scale1To10Students.length > 0 && (
              <div className="p-3.5 bg-amber-500/10 border border-amber-400/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Terdeteksi <span className="font-bold text-amber-100">{scale1To10Students.length} siswa</span> dengan nilai berskala <span className="font-bold">1–10</span>. Nilai berskala 1–10 tidak dapat disimpan.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleConvertSheetScale1To10}
                  className="bg-amber-500 text-pixel-navy hover:bg-amber-400 font-bold text-xs h-8 gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Konversi ke Skala 10–100 (×10)
                </Button>
              </div>
            )}

            <SmartToolbar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder="Cari siswa berdasarkan nama, NIS, atau kelas..."
              totalCount={students.length}
              filteredCount={filteredStudents.length}
              activeFilters={activeFilters}
              onResetFilters={handleResetFilters}
              selectedCount={selectedCount}
              onClearSelection={clearSelection}
              filters={
                <>
                  <select
                    aria-label="Filter Kelas"
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Semua Kelas</option>
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        Kelas {cls}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter Status Nilai"
                    value={filterGraded}
                    onChange={(e) => setFilterGraded(e.target.value)}
                    className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Semua Status</option>
                    <option value="ungraded">Belum Dinilai</option>
                    <option value="graded">Sudah Dinilai</option>
                  </select>
                </>
              }
              bulkActions={
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="Nilai (0-100)"
                    value={bulkScoreValue}
                    onChange={(e) => setBulkScoreValue(e.target.value)}
                    className="h-8 w-28 rounded-none bg-pixel-panel border-pixel-gray/60 text-sm text-pixel-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkSetScore('attitude_score')}
                    className="h-8 border-pixel-blue/60 text-pixel-blue hover:bg-pixel-blue/15 font-retro text-sm"
                  >
                    Set Sikap
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkSetScore('skill_score')}
                    className="h-8 border-pixel-blue/60 text-pixel-blue hover:bg-pixel-blue/15 font-retro text-sm"
                  >
                    Set Keterampilan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkSetScore('activity_score')}
                    className="h-8 border-pixel-blue/60 text-pixel-blue hover:bg-pixel-blue/15 font-retro text-sm"
                  >
                    Set Aktivitas
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleBulkFillFromAttendance}
                    className="h-8 border-pixel-green/60 text-pixel-green hover:bg-pixel-green/15 font-retro text-sm gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Aktivitas = Absensi
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleBulkClearScores}
                    className="h-8 border-pixel-red/60 text-pixel-red hover:bg-pixel-red/15 font-retro text-sm gap-1"
                  >
                    <Eraser className="w-3.5 h-3.5" /> Kosongkan
                  </Button>
                </div>
              }
            />

            <Card className="border-pixel-gray/30 shadow-pixel-sm bg-pixel-panel overflow-hidden">
              <CardContent className="p-0">
                <StickyTable
                  loading={false}
                  visibleCount={visibleCount}
                  totalCount={totalCount}
                  hasMore={hasMore}
                  onLoadMore={loadMore}
                  onShowAll={showAll}
                  sentinelRef={sentinelRef}
                >
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
                      <tr className="border-b border-pixel-gray/40 font-retro text-base text-pixel-lavender uppercase tracking-wider">
                        <th className="px-4 py-3.5 w-10">
                          <input
                            type="checkbox"
                            aria-label="Pilih semua siswa"
                            checked={isAllSelected}
                            onChange={toggleAll}
                            className="w-4 h-4 accent-pixel-blue cursor-pointer"
                          />
                        </th>
                        <th className="px-4 py-3.5">Nama Siswa</th>
                        <th className="px-4 py-3.5 w-20 text-center">Kelas</th>
                        <th className="px-4 py-3.5 w-24 text-center">Absensi</th>
                        <th className="px-3 py-3.5 w-28 text-center">Sikap</th>
                        <th className="px-3 py-3.5 w-28 text-center">Keterampilan</th>
                        <th className="px-3 py-3.5 w-28 text-center">Aktivitas</th>
                        <th className="px-3 py-3.5 w-24 text-center">Huruf Mutu</th>
                        <th className="px-4 py-3.5 w-1/3">Catatan / Rekomendasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                      {visibleStudents.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                            Tidak ada siswa yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        visibleStudents.map((student) => {
                          const studentGr = gradesSheet[student.id] || {
                            attitude_score: '',
                            skill_score: '',
                            activity_score: '',
                            notes: '',
                          }
                          const checked = isSelected(student.id)
                          const pct = student.attendancePercentage ?? 0
                          const pctBadge =
                            pct >= 80
                              ? 'bg-pixel-green/15 text-pixel-green border-pixel-green/40'
                              : pct >= 50
                                ? 'bg-pixel-yellow/15 text-pixel-yellow border-pixel-yellow/40'
                                : 'bg-pixel-red/15 text-pixel-red border-pixel-red/40'

                          const hasAnyScore = [
                            studentGr.attitude_score,
                            studentGr.skill_score,
                            studentGr.activity_score,
                          ].some((v) => v !== '' && v !== null && v !== undefined && !isNaN(Number(v)))
                          const gradeStats = hasAnyScore ? enrichGradeStats(studentGr) : null
                          const predikatBadgeClass =
                            gradeStats?.predikat === 'A'
                              ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50'
                              : gradeStats?.predikat === 'B'
                                ? 'bg-blue-500/20 text-blue-400 border-blue-500/50'
                                : gradeStats?.predikat === 'C'
                                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/50'
                                  : 'bg-rose-500/20 text-rose-400 border-rose-500/50'

                          return (
                            <tr
                              key={student.id}
                              className={`transition-colors ${
                                checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/40'
                              }`}
                            >
                              <td className="px-4 py-3.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Pilih ${student.full_name}`}
                                  checked={checked}
                                  onChange={() => toggleRow(student.id)}
                                  className="w-4 h-4 accent-pixel-blue cursor-pointer"
                                />
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="block font-semibold text-pixel-white text-base leading-tight">
                                  {student.full_name}
                                </span>
                                <span className="text-xs text-pixel-lavender font-mono">
                                  NIS: {student.nis}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-center">
                                <span className="inline-block px-2.5 py-0.5 font-retro text-base bg-pixel-navy border border-pixel-gray/50 text-pixel-peach">
                                  {student.class}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-center">
                                <span className={`inline-block px-2 py-0.5 font-mono text-xs font-bold border ${pctBadge}`}>
                                  {pct}%
                                </span>
                              </td>
                              <td className="px-3 py-3.5">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={`Nilai sikap ${student.full_name}`}
                                  value={studentGr.attitude_score}
                                  onChange={(e) => handleScoreChange(student.id, 'attitude_score', e.target.value)}
                                  onBlur={(e) => handleScoreBlur(e.target.value)}
                                  placeholder="0-100"
                                  className={`text-center font-mono font-bold text-pixel-white bg-pixel-navy/60 focus-visible:border-pixel-blue ${
                                    isScale1To10Score(studentGr.attitude_score)
                                      ? 'border-amber-400 text-amber-300'
                                      : 'border-pixel-gray/50'
                                  }`}
                                />
                                {isScale1To10Score(studentGr.attitude_score) && (
                                  <p className="text-[10px] text-amber-300 text-center mt-0.5">Skala 1–10?</p>
                                )}
                              </td>
                              <td className="px-3 py-3.5">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={`Nilai keterampilan ${student.full_name}`}
                                  value={studentGr.skill_score}
                                  onChange={(e) => handleScoreChange(student.id, 'skill_score', e.target.value)}
                                  onBlur={(e) => handleScoreBlur(e.target.value)}
                                  placeholder="0-100"
                                  className={`text-center font-mono font-bold text-pixel-white bg-pixel-navy/60 focus-visible:border-pixel-blue ${
                                    isScale1To10Score(studentGr.skill_score)
                                      ? 'border-amber-400 text-amber-300'
                                      : 'border-pixel-gray/50'
                                  }`}
                                />
                                {isScale1To10Score(studentGr.skill_score) && (
                                  <p className="text-[10px] text-amber-300 text-center mt-0.5">Skala 1–10?</p>
                                )}
                              </td>
                              <td className="px-3 py-3.5">
                                <Input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={`Nilai aktivitas ${student.full_name}`}
                                  value={studentGr.activity_score}
                                  onChange={(e) => handleScoreChange(student.id, 'activity_score', e.target.value)}
                                  onBlur={(e) => handleScoreBlur(e.target.value)}
                                  placeholder="0-100"
                                  className={`text-center font-mono font-bold text-pixel-white bg-pixel-navy/60 focus-visible:border-pixel-blue ${
                                    isScale1To10Score(studentGr.activity_score)
                                      ? 'border-amber-400 text-amber-300'
                                      : 'border-pixel-gray/50'
                                  }`}
                                />
                                {isScale1To10Score(studentGr.activity_score) && (
                                  <p className="text-[10px] text-amber-300 text-center mt-0.5">Skala 1–10?</p>
                                )}
                              </td>
                              <td className="px-3 py-3.5 text-center">
                                {gradeStats ? (
                                  <div className="inline-flex flex-col items-center gap-0.5">
                                    <span
                                      className={`inline-flex items-center justify-center w-8 h-7 font-retro text-base font-bold border rounded-none ${predikatBadgeClass}`}
                                      title={`Rata-rata: ${gradeStats.avg} (Predikat ${gradeStats.predikat})`}
                                    >
                                      {gradeStats.predikat}
                                    </span>
                                    <span className="text-[10px] font-mono text-pixel-lavender">
                                      Rata: {gradeStats.avg}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-pixel-lavender/60 font-mono">—</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <Input
                                  type="text"
                                  aria-label={`Catatan ${student.full_name}`}
                                  placeholder="Rekomendasi / catatan perkembangan..."
                                  value={studentGr.notes}
                                  onChange={(e) => handleNotesChange(student.id, e.target.value)}
                                  className="w-full bg-pixel-navy/60 border-pixel-gray/50 focus-visible:border-pixel-blue"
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
          </div>
        )
      ) : (
 <div className="p-8 text-center text-pixel-lavender bg-pixel-panel rounded-none border border-pixel-gray/30 shadow-pixel-sm flex flex-col items-center gap-2">
 <Info className="w-8 h-8 text-pixel-peach" />
 <span>Silakan hubungi admin untuk mendaftarkan Anda ke ekstrakurikuler terlebih dahulu.</span>
 </div>
 )}
 </div>
 )
}
