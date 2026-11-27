import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Plus, Trash2, BookOpen, GraduationCap,
  X, Check, ShieldAlert, Calendar, Award, Upload
} from 'lucide-react'
import ImportCSVModal from '../../components/import/ImportCSVModal'
import { auditLogService } from '../../utils/auditLogService'
import { useAuthStore } from '../../stores/authStore'
import { SmartToolbar } from '@/components/ui/SmartToolbar'
import { InlineEditCell } from '@/components/ui/InlineEditCell'
import { StickyTable } from '@/components/ui/StickyTable'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { useRowSelection } from '@/hooks/useRowSelection'

export default function EnrollmentManagement() {
 const { user } = useAuthStore()
 const [loading, setLoading] = useState(false)
 const [searchQuery, setSearchQuery] = useState('')
 const [errorMsg, setErrorMsg] = useState('')
 const [successMsg, setSuccessMsg] = useState('')

 // Tab State ('aktif' / 'pending')
 const [activeTab, setActiveTab] = useState('aktif')

  // Filter States
  const [filterEkskul, setFilterEkskul] = useState('')
  const [filterSemester, setFilterSemester] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [bulkProcessing, setBulkProcessing] = useState(false)

 // Data States
 const [enrollments, setEnrollments] = useState([])
 const [students, setStudents] = useState([])
 const [extracurriculars, setExtracurriculars] = useState([])

 // Modal States
 const [isModalOpen, setIsModalOpen] = useState(false)
 const [isImportModalOpen, setIsImportModalOpen] = useState(false)
 
 // Form States
 const [form, setForm] = useState({
 student_id: '',
 extracurricular_id: '',
 semester: 'Ganjil',
 academic_year: '2026/2027',
 status: 'active'
 })

 // Search/Filter for Student inside Form (Autocomplete)
 const [formStudentSearch, setFormStudentSearch] = useState('')
 const [showStudentDropdown, setShowStudentDropdown] = useState(false)

 useEffect(() => {
 fetchData()
 }, [])

 const fetchData = async () => {
  setLoading(true)
  setErrorMsg('')
  try {
    const [
      { data: studentsData, error: sErr },
      { data: ekskulData, error: eErr },
      { data: enrollmentsData, error: enErr }
    ] = await Promise.all([
      supabase
        .from('students')
        .select('id, nis, full_name, class')
        .order('full_name', { ascending: true }),
      supabase
        .from('extracurriculars')
        .select('id, name, is_active')
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase
        .from('enrollments')
        .select(`
          *,
          student:student_id (nis, full_name, class, gender, phone),
          extracurricular:extracurricular_id (name)
        `)
        .order('enrolled_at', { ascending: false })
    ])

    if (sErr) throw sErr
    if (eErr) throw eErr
    if (enErr) throw enErr

    setStudents(studentsData || [])
    setExtracurriculars(ekskulData || [])
    setEnrollments(enrollmentsData || [])
  } catch (err) {
    console.error(err)
    setErrorMsg('Gagal memuat data pendaftaran: ' + err.message)
  } finally {
    setLoading(false)
  }
 }

  const handleOpenModal = () => {
    const currentYear = new Date().getFullYear()
    const defaultAcademicYear = `${currentYear}/${currentYear + 1}`
    setForm({
      student_id: '',
      extracurricular_id: extracurriculars.length > 0 ? extracurriculars[0].id : '',
      semester: 'Ganjil',
      academic_year: defaultAcademicYear,
      status: 'active'
    })
    setFormStudentSearch('')
    setShowStudentDropdown(false)
    setIsModalOpen(true)
  }

 const handleSubmit = async (e) => {
 e.preventDefault()
 setErrorMsg('')
 setSuccessMsg('')

 if (!form.student_id) {
 setErrorMsg('Harap pilih siswa terlebih dahulu.')
 return
 }

 try {
 // Periksa apakah pendaftaran yang sama sudah terdaftar
 const alreadyExists = enrollments.some(
 en => en.student_id === form.student_id && 
 en.extracurricular_id === form.extracurricular_id && 
 en.semester === form.semester && 
 en.academic_year === form.academic_year
 )

 if (alreadyExists) {
 throw new Error('Siswa tersebut sudah terdaftar di ekskul ini pada semester dan tahun ajaran yang dipilih.')
 }

 const studentActivePendingCount = enrollments.filter(en => 
 en.student_id === form.student_id && 
 (en.status === 'active' || en.status === 'pending')
 ).length

 if (studentActivePendingCount >= 3) {
 throw new Error('Gagal: Siswa ini sudah mencapai batas maksimal pendaftaran (3 Ekstrakurikuler).')
 }

 const { data: newEnrollment, error } = await supabase
 .from('enrollments')
 .insert([form])
 .select(`*, student:student_id (full_name, nis, class), extracurricular:extracurricular_id (name)`)
 .single()
 if (error) throw error

 await auditLogService.logEvent(
 user?.id, user?.email,
 'CREATE_ENROLLMENT',
 `Mendaftarkan ${newEnrollment.student?.full_name} ke ${newEnrollment.extracurricular?.name}`,
 { targetTable: 'enrollments', targetId: newEnrollment.id, beforeState: null, afterState: form }
 )

 setSuccessMsg('Siswa berhasil didaftarkan ke ekstrakurikuler.')
 setIsModalOpen(false)
 fetchData()
 } catch (err) {
 setErrorMsg(err.message)
 }
 }

 const handleDelete = async (id) => {
 if (!confirm('Apakah Anda yakin ingin menghapus/menolak data pendaftaran ini?')) return
 setErrorMsg('')
 try {
 // Ambil data sebelum dihapus untuk before_state
 const { data: enrollData } = await supabase
 .from('enrollments')
 .select(`*, student:student_id (full_name, nis), extracurricular:extracurricular_id (name)`)
 .eq('id', id)
 .single()

 const { error } = await supabase
 .from('enrollments')
 .delete()
 .eq('id', id)
 if (error) throw error

 await auditLogService.logEvent(
 user?.id, user?.email,
 'DELETE_ENROLLMENT',
 `Menghapus pendaftaran ${enrollData?.student?.full_name} dari ${enrollData?.extracurricular?.name}`,
 {
 targetTable: 'enrollments',
 targetId: id,
 beforeState: {
 id: enrollData.id,
 student_id: enrollData.student_id,
 extracurricular_id: enrollData.extracurricular_id,
 semester: enrollData.semester,
 academic_year: enrollData.academic_year,
 status: enrollData.status
 },
 afterState: null
 }
 )
 setSuccessMsg('Pendaftaran berhasil dihapus/ditolak.')
 fetchData()
 } catch (err) {
 setErrorMsg(err.message)
 }
 }

 const handleStatusChange = async (id, newStatus) => {
 setErrorMsg('')
 try {
 // Ambil status lama untuk before_state
 const { data: currentData } = await supabase
 .from('enrollments')
 .select('status, student:student_id (full_name), extracurricular:extracurricular_id (name)')
 .eq('id', id)
 .single()

 const { error } = await supabase
 .from('enrollments')
 .update({ status: newStatus })
 .eq('id', id)
 if (error) throw error

 await auditLogService.logEvent(
 user?.id, user?.email,
 'TOGGLE_ENROLLMENT',
 `Mengubah status pendaftaran ${currentData?.student?.full_name} ke ${currentData?.extracurricular?.name} menjadi ${newStatus}`,
 {
 targetTable: 'enrollments',
 targetId: id,
 beforeState: { status: currentData?.status },
 afterState: { status: newStatus }
 }
 )
 setSuccessMsg(newStatus === 'active' ? 'Pendaftaran berhasil disetujui!' : 'Status pendaftaran berhasil diubah.')
 fetchData()
 } catch (err) {
 setErrorMsg(err.message)
 }
 }

  const handleInlineUpdate = async (id, field, newValue) => {
    setErrorMsg('')
    try {
      const current = enrollments.find((e) => e.id === id)
      const { error } = await supabase
        .from('enrollments')
        .update({ [field]: newValue })
        .eq('id', id)
      if (error) throw error

      await auditLogService.logEvent(
        user?.id,
        user?.email,
        'UPDATE_ENROLLMENT',
        `Mengubah ${field} pendaftaran ${current?.student?.full_name || id} menjadi ${newValue}`,
        {
          targetTable: 'enrollments',
          targetId: id,
          beforeState: { [field]: current?.[field] },
          afterState: { [field]: newValue },
        }
      )

      setEnrollments((prev) =>
        prev.map((item) => (item.id === id ? { ...item, [field]: newValue } : item))
      )
      setSuccessMsg('Perubahan berhasil disimpan.')
    } catch (err) {
      setErrorMsg(err.message)
      throw err
    }
  }

  const handleBulkStatusChange = async (newStatus) => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    setBulkProcessing(true)
    setErrorMsg('')
    try {
      const { error } = await supabase
        .from('enrollments')
        .update({ status: newStatus })
        .in('id', ids)
      if (error) throw error

      await auditLogService.logEvent(
        user?.id,
        user?.email,
        'BULK_UPDATE_ENROLLMENT',
        `Mengubah status ${ids.length} pendaftaran menjadi ${newStatus}`,
        { targetTable: 'enrollments', targetId: ids.join(','), afterState: { status: newStatus, count: ids.length } }
      )

      setSuccessMsg(`${ids.length} pendaftaran berhasil diubah menjadi ${newStatus}.`)
      clearSelection()
      fetchData()
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBulkProcessing(false)
    }
  }

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    if (!confirm(`Apakah Anda yakin ingin menghapus/menolak ${ids.length} data pendaftaran terpilih?`)) return
    setBulkProcessing(true)
    setErrorMsg('')
    try {
      const { error } = await supabase
        .from('enrollments')
        .delete()
        .in('id', ids)
      if (error) throw error

      await auditLogService.logEvent(
        user?.id,
        user?.email,
        'BULK_DELETE_ENROLLMENT',
        `Menghapus ${ids.length} pendaftaran terpilih`,
        { targetTable: 'enrollments', targetId: ids.join(',') }
      )

      setSuccessMsg(`${ids.length} pendaftaran berhasil dihapus.`)
      clearSelection()
      fetchData()
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBulkProcessing(false)
    }
  }

  // Filter Autocomplete Siswa di Form
 const filteredFormStudents = formStudentSearch.trim() === ''
 ? []
 : students.filter(s => 
 s.full_name.toLowerCase().includes(formStudentSearch.toLowerCase()) ||
 s.nis.includes(formStudentSearch)
 ).slice(0, 5) // Batasi 5 hasil

 const handleSelectStudent = (student) => {
 setForm({...form, student_id: student.id})
 setFormStudentSearch(`${student.full_name} (${student.class})`)
 setShowStudentDropdown(false)
 }

  // Filter List Pendaftaran
  const filteredEnrollments = useMemo(() => {
    return enrollments.filter((en) => {
      if (activeTab === 'aktif' && en.status === 'pending') return false
      if (activeTab === 'pending' && en.status !== 'pending') return false

      const q = searchQuery.toLowerCase()
      const matchSearch =
        !q ||
        en.student?.full_name?.toLowerCase().includes(q) ||
        en.student?.nis?.includes(searchQuery) ||
        en.extracurricular?.name?.toLowerCase().includes(q)

      const matchEkskul = filterEkskul === '' || en.extracurricular_id === filterEkskul
      const matchSemester = filterSemester === '' || en.semester === filterSemester
      const matchStatus = activeTab !== 'aktif' || filterStatus === '' || en.status === filterStatus

      return matchSearch && matchEkskul && matchSemester && matchStatus
    })
  }, [enrollments, activeTab, searchQuery, filterEkskul, filterSemester, filterStatus])

  const tabTotalCount = useMemo(
    () =>
      enrollments.filter((en) =>
        activeTab === 'aktif' ? en.status !== 'pending' : en.status === 'pending'
      ).length,
    [enrollments, activeTab]
  )

  const {
    visibleItems: visibleEnrollments,
    visibleCount,
    totalCount,
    hasMore,
    loadMore,
    showAll,
    sentinelRef,
  } = useInfiniteScroll(filteredEnrollments, {
    pageSize: 30,
    resetDeps: [activeTab, searchQuery, filterEkskul, filterSemester, filterStatus],
  })

  const {
    selectedIds,
    selectedCount,
    isAllSelected,
    toggleRow,
    toggleAll,
    clearSelection,
    isSelected,
  } = useRowSelection(filteredEnrollments, (e) => e.id, [activeTab, searchQuery, filterEkskul, filterSemester, filterStatus])

  const activeFilters = useMemo(() => {
    const chips = []
    if (filterEkskul) {
      const name = extracurriculars.find((e) => e.id === filterEkskul)?.name || filterEkskul
      chips.push({ key: 'ekskul', label: 'Ekskul', value: name, onRemove: () => setFilterEkskul('') })
    }
    if (filterSemester) {
      chips.push({ key: 'semester', label: 'Semester', value: filterSemester, onRemove: () => setFilterSemester('') })
    }
    if (activeTab === 'aktif' && filterStatus) {
      const labels = { active: 'Aktif', inactive: 'Non-aktif', completed: 'Selesai' }
      chips.push({ key: 'status', label: 'Status', value: labels[filterStatus] || filterStatus, onRemove: () => setFilterStatus('') })
    }
    return chips
  }, [filterEkskul, filterSemester, filterStatus, activeTab, extracurriculars])

  const handleResetFilters = () => {
    setSearchQuery('')
    setFilterEkskul('')
    setFilterSemester('')
    setFilterStatus('')
  }

 // Hitung jumlah pending approvals
 const pendingCount = enrollments.filter(en => en.status === 'pending').length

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
 <h1 className="font-pixel text-xs pixel-text-shadow leading-loose text-pixel-white">Manajemen Pendaftaran Ekskul</h1>
 <p className="text-pixel-lavender text-sm">Daftarkan siswa ke kelas ekstrakurikuler serta kelola status keaktifan mereka.</p>
 </div>
 <div className="flex gap-2 w-full sm:w-auto">
 <Button onClick={() => setIsImportModalOpen(true)} variant="outline" className="gap-2 flex-1 sm:flex-none">
 <Upload className="w-4 h-4" /> Import Excel
 </Button>
 <Button onClick={handleOpenModal} className="gap-2 flex-1 sm:flex-none">
 <Plus className="w-4 h-4" /> Daftarkan Siswa
 </Button>
 </div>
 </div>

 {/* Tabs Navigasi */}
 <div className="flex border-b border-pixel-gray gap-2">
 <button
 onClick={() => setActiveTab('aktif')}
 className={`flex items-center gap-2 px-4 py-3 font-retro text-lg border-b-2 -mb-px ${
 activeTab === 'aktif'
 ? 'border-primary text-primary'
 : 'border-transparent text-pixel-lavender hover:text-pixel-peach hover:border-slate-300'
 }`}
 >
 <Check className="w-4 h-4" />
 Pendaftaran Aktif
 </button>
 <button
 onClick={() => setActiveTab('pending')}
 className={`flex items-center gap-2 px-4 py-3 font-retro text-lg border-b-2 -mb-px relative ${
 activeTab === 'pending'
 ? 'border-primary text-primary'
 : 'border-transparent text-pixel-lavender hover:text-pixel-peach hover:border-slate-300'
 }`}
 >
 <Calendar className="w-4 h-4" />
 Permintaan Persetujuan
 {pendingCount > 0 && (
 <span className="ml-1.5 px-2 py-0.5 rounded-none bg-pixel-red/100 text-[10px] font-bold text-white">
 {pendingCount}
 </span>
 )}
 </button>
 </div>

      {/* Smart Toolbar (Search, Filters, Chips, Bulk Action Bar) */}
      <SmartToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari nama siswa, NIS, atau ekstrakurikuler..."
        totalCount={tabTotalCount}
        filteredCount={filteredEnrollments.length}
        activeFilters={activeFilters}
        onResetFilters={handleResetFilters}
        selectedCount={selectedCount}
        onClearSelection={clearSelection}
        filters={
          <>
            <select
              aria-label="Filter Ekstrakurikuler"
              value={filterEkskul}
              onChange={(e) => setFilterEkskul(e.target.value)}
              className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Semua Ekskul</option>
              {extracurriculars.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Semester"
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Semua Semester</option>
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
            {activeTab === 'aktif' && (
              <select
                aria-label="Filter Status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Non-aktif</option>
                <option value="completed">Selesai</option>
              </select>
            )}
          </>
        }
        bulkActions={
          activeTab === 'pending' ? (
            <>
              <Button
                type="button"
                size="sm"
                disabled={bulkProcessing}
                onClick={() => handleBulkStatusChange('active')}
                className="h-8 bg-pixel-green text-pixel-black hover:bg-pixel-green/90 font-retro text-base gap-1.5"
              >
                <Check className="w-4 h-4" /> Setujui ({selectedCount})
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkProcessing}
                onClick={handleBulkDelete}
                className="h-8 border-pixel-red text-pixel-red hover:bg-pixel-red/15 font-retro text-base gap-1.5"
              >
                <Trash2 className="w-4 h-4" /> Tolak ({selectedCount})
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkProcessing}
                onClick={() => handleBulkStatusChange('active')}
                className="h-8 border-pixel-green/60 text-pixel-green hover:bg-pixel-green/15 font-retro text-base"
              >
                Set Aktif
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkProcessing}
                onClick={() => handleBulkStatusChange('inactive')}
                className="h-8 border-pixel-orange/60 text-pixel-orange hover:bg-pixel-orange/15 font-retro text-base"
              >
                Set Non-aktif
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkProcessing}
                onClick={() => handleBulkStatusChange('completed')}
                className="h-8 border-pixel-blue/60 text-pixel-blue hover:bg-pixel-blue/15 font-retro text-base"
              >
                Set Selesai
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkProcessing}
                onClick={handleBulkDelete}
                className="h-8 border-pixel-red text-pixel-red hover:bg-pixel-red/15 font-retro text-base gap-1"
              >
                <Trash2 className="w-4 h-4" /> Hapus ({selectedCount})
              </Button>
            </>
          )
        }
      />

      {/* Enrollments Table with Sticky Header & Infinite Scroll */}
      <Card className="border-pixel-gray/30 shadow-pixel-sm overflow-hidden bg-pixel-panel">
        <CardContent className="p-0">
          <StickyTable
            loading={loading}
            loadingText="Memuat data pendaftaran..."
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
                      aria-label="Pilih semua pendaftaran"
                      checked={isAllSelected}
                      onChange={toggleAll}
                      className="w-4 h-4 accent-pixel-blue cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3.5">Siswa</th>
                  <th className="px-4 py-3.5">Kelas</th>
                  {activeTab === 'pending' && <th className="px-4 py-3.5">No. Telp</th>}
                  <th className="px-4 py-3.5">Ekstrakurikuler</th>
                  <th className="px-4 py-3.5">Semester</th>
                  <th className="px-4 py-3.5">Tahun Ajaran</th>
                  {activeTab === 'aktif' && <th className="px-4 py-3.5">Status</th>}
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                {visibleEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={activeTab === 'pending' ? 8 : 8} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                      Tidak ada pendaftaran ditemukan.
                    </td>
                  </tr>
                ) : (
                  visibleEnrollments.map((en) => {
                    const checked = isSelected(en.id)
                    let statusStyle = 'bg-pixel-navy text-pixel-peach border-pixel-gray/50'
                    if (en.status === 'active') statusStyle = 'bg-pixel-green/15 text-pixel-green border-pixel-green/50 font-bold'
                    if (en.status === 'inactive') statusStyle = 'bg-pixel-orange/15 text-pixel-orange border-pixel-orange/50'
                    if (en.status === 'completed') statusStyle = 'bg-pixel-blue/15 text-pixel-blue border-pixel-blue/50 font-bold'

                    return (
                      <tr
                        key={en.id}
                        className={`transition-colors ${
                          checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/55'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            aria-label={`Pilih ${en.student?.full_name}`}
                            checked={checked}
                            onChange={() => toggleRow(en.id)}
                            className="w-4 h-4 accent-pixel-blue cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-pixel-white text-base leading-tight">
                            {en.student?.full_name}
                          </div>
                          <div className="font-mono text-xs text-pixel-lavender mt-0.5">
                            NIS: {en.student?.nis}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-block px-2.5 py-0.5 font-retro text-base bg-pixel-navy border border-pixel-gray/50 text-pixel-peach">
                            {en.student?.class || '-'}
                          </span>
                        </td>
                        {activeTab === 'pending' && (
                          <td className="px-4 py-3.5 text-pixel-lavender font-mono text-xs">
                            {en.student?.phone || '-'}
                          </td>
                        )}
                        <td className="px-4 py-3.5">
                          <div className="inline-flex items-center gap-1.5 font-semibold text-pixel-white">
                            <Award className="w-4 h-4 text-pixel-yellow shrink-0" />
                            <span>{en.extracurricular?.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <InlineEditCell
                            value={en.semester}
                            type="select"
                            ariaLabel="Edit semester"
                            options={[
                              { value: 'Ganjil', label: 'Ganjil' },
                              { value: 'Genap', label: 'Genap' },
                            ]}
                            onSave={(val) => handleInlineUpdate(en.id, 'semester', val)}
                            displayClassName="font-retro text-base text-pixel-white"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <InlineEditCell
                            value={en.academic_year}
                            type="text"
                            ariaLabel="Edit tahun ajaran"
                            onSave={(val) => handleInlineUpdate(en.id, 'academic_year', val)}
                            displayClassName="font-mono text-xs text-pixel-lavender"
                          />
                        </td>
                        {activeTab === 'aktif' && (
                          <td className="px-4 py-3.5">
                            <select
                              aria-label={`Ubah status ${en.student?.full_name}`}
                              value={en.status}
                              onChange={(e) => handleStatusChange(en.id, e.target.value)}
                              className={`px-2.5 py-1 rounded-none font-retro text-base border cursor-pointer focus:ring-2 focus:ring-primary ${statusStyle}`}
                            >
                              <option value="active" className="bg-pixel-panel text-pixel-white">Aktif</option>
                              <option value="inactive" className="bg-pixel-panel text-pixel-white">Non-aktif</option>
                              <option value="completed" className="bg-pixel-panel text-pixel-white">Selesai</option>
                            </select>
                          </td>
                        )}
                        <td className="px-4 py-3.5 text-right">
                          {activeTab === 'aktif' ? (
                            <Button
                              onClick={() => handleDelete(en.id)}
                              variant="ghost"
                              size="icon"
                              aria-label={`Hapus pendaftaran ${en.student?.full_name}`}
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          ) : (
                            <div className="flex justify-end gap-2">
                              <Button
                                onClick={() => handleStatusChange(en.id, 'active')}
                                size="sm"
                                className="bg-pixel-green text-pixel-black hover:bg-pixel-green/90 gap-1 h-8 text-xs font-bold"
                              >
                                <Check className="w-3.5 h-3.5" /> Setujui
                              </Button>
                              <Button
                                onClick={() => handleDelete(en.id)}
                                variant="outline"
                                size="sm"
                                className="text-pixel-red border-pixel-red/40 hover:bg-pixel-red/15 gap-1 h-8 text-xs"
                              >
                                <X className="w-3.5 h-3.5" /> Tolak
                              </Button>
                            </div>
                          )}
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

 {/* --- MODAL DAFTARKAN SISWA --- */}
 {isModalOpen && (
 <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
 <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
 <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
 <h3 className="font-bold text-pixel-white text-lg flex items-center gap-2">
 <BookOpen className="w-5 h-5 text-primary" />
 Pendaftaran Baru
 </h3>
 <Button onClick={() => setIsModalOpen(false)} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
 <X className="w-4 h-4" />
 </Button>
 </div>
 <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
 
 {/* Autocomplete Input untuk Cari Siswa */}
 <div className="space-y-1.5 relative">
 <Label htmlFor="s_search">Cari Siswa (Ketik Nama / NIS)</Label>
 <div className="relative">
 <GraduationCap className="absolute left-3 top-1/2 -translate-y-1/2 text-pixel-lavender w-4 h-4" />
 <Input
 id="s_search"
 required
 placeholder="Contoh: Budi, 2026..."
 value={formStudentSearch}
 onChange={(e) => {
 setFormStudentSearch(e.target.value)
 setShowStudentDropdown(true)
 if (!e.target.value) {
 setForm({...form, student_id: ''})
 }
 }}
 onFocus={() => setShowStudentDropdown(true)}
 className="pl-9"
 />
 </div>
 
 {/* Autocomplete Dropdown List */}
 {showStudentDropdown && filteredFormStudents.length > 0 && (
 <div className="absolute z-10 w-full mt-1 bg-pixel-panel border border-pixel-gray rounded-none shadow-pixel max-h-40 overflow-y-auto divide-y-2 divide-pixel-gray/30">
 {filteredFormStudents.map(student => (
 <button
 type="button"
 key={student.id}
 onClick={() => handleSelectStudent(student)}
 className="w-full text-left px-4 py-2 text-sm hover:bg-pixel-navy flex flex-col"
 >
 <span className="font-medium text-pixel-white">{student.full_name}</span>
 <span className="text-xs text-pixel-lavender font-mono">NIS: {student.nis} • Kelas: {student.class}</span>
 </button>
 ))}
 </div>
 )}
 {showStudentDropdown && formStudentSearch.length > 0 && filteredFormStudents.length === 0 && !form.student_id && (
 <div className="absolute z-10 w-full mt-1 bg-pixel-panel border border-pixel-gray rounded-none shadow-pixel p-3 text-center text-xs text-pixel-lavender">
 Siswa tidak ditemukan.
 </div>
 )}
 </div>

 {/* Pilih Ekskul */}
 <div className="space-y-1.5">
 <Label htmlFor="e_select">Pilih Ekstrakurikuler</Label>
 <select
 id="e_select"
 required
 className="flex h-10 w-full rounded-none border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 value={form.extracurricular_id}
 onChange={e => setForm({...form, extracurricular_id: e.target.value})}
 >
 {extracurriculars.map(e => (
 <option key={e.id} value={e.id}>{e.name}</option>
 ))}
 </select>
 </div>

 <div className="grid grid-cols-2 gap-4">
 {/* Semester */}
 <div className="space-y-1.5">
 <Label htmlFor="sem_select">Semester</Label>
 <select
 id="sem_select"
 required
 className="flex h-10 w-full rounded-none border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none"
 value={form.semester}
 onChange={e => setForm({...form, semester: e.target.value})}
 >
 <option value="Ganjil">Ganjil</option>
 <option value="Genap">Genap</option>
 </select>
 </div>

 {/* Tahun Ajaran */}
 <div className="space-y-1.5">
 <Label htmlFor="ta_select">Tahun Ajaran</Label>
 <Input
 id="ta_select"
 required
 placeholder="Contoh: 2026/2027"
 value={form.academic_year}
 onChange={e => setForm({...form, academic_year: e.target.value})}
 />
 </div>
 </div>

 <div className="pt-4 border-t border-pixel-gray/30 flex justify-end gap-2 sticky bottom-0 bg-pixel-panel py-3 z-10 shadow-pixel-sm">
 <Button type="button" onClick={() => setIsModalOpen(false)} variant="outline">Batal</Button>
 <Button type="submit">Daftarkan</Button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* --- MODAL IMPORT ENROLLMENT --- */}
 <ImportCSVModal
 isOpen={isImportModalOpen}
 onClose={() => setIsImportModalOpen(false)}
 type="enrollments"
 onSuccess={() => { fetchData(); setSuccessMsg('Import enrollment selesai! Data pendaftaran telah diperbarui.') }}
 />
 </div>
 )
}
