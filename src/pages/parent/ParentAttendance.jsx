import { useState, useEffect } from 'react'
import { useParentChildren } from '../../hooks/useParentChildren'
import { useAttendanceSummary } from '../../hooks/useAttendanceSummary'
import { supabase } from '../../lib/supabaseClient'
import Calendar from 'react-calendar'
import 'react-calendar/dist/Calendar.css'
import {
 Select,
 SelectContent,
 SelectItem,
 SelectTrigger,
 SelectValue,
} from"@/components/ui/select"
import { ClipboardCheck, Loader2, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addKopSuratToPDF } from '../../utils/pdfHelper'

import '../../pages/student/calendar-overrides.css'

export default function ParentAttendance() {
 const { selectedChild, loading: childrenLoading } = useParentChildren()
 const studentId = selectedChild?.id
 const [enrollments, setEnrollments] = useState([])
 const [selectedEkskul, setSelectedEkskul] = useState('')
 const [loading, setLoading] = useState(true)

 useEffect(() => {
 if (studentId) {
 fetchEnrollments()
 } else {
 setEnrollments([])
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [studentId])

 const fetchEnrollments = async () => {
 setLoading(true)
 try {
 const { data } = await supabase
 .from('enrollments')
 .select(`
 extracurricular_id,
 extracurriculars(id, name)
 `)
 .eq('student_id', studentId)
 .eq('status', 'active')
 
 const list = (data || []).map(d => ({
 id: d.extracurriculars.id,
 name: d.extracurriculars.name
 }))

 setEnrollments(list)
 if (list.length > 0) {
 setSelectedEkskul(list[0].id)
 }
 } catch (err) {
 console.error(err)
 } finally {
 setLoading(false)
 }
 }

 const { summary, attendances, loading: attLoading } = useAttendanceSummary(studentId, selectedEkskul)

 const getTileClassName = ({ date, view }) => {
 if (view === 'month') {
 const dateStr = date.toLocaleDateString('sv-SE')
 
 const att = attendances.find(a => a.session?.session_date === dateStr)
 if (att) {
 if (att.status === 'hadir') return 'bg-emerald-100 text-pixel-green font-bold rounded-none border-2 border-white'
 if (att.status === 'izin') return 'bg-amber-100 text-amber-700 font-bold rounded-none border-2 border-white'
 if (att.status === 'alpha') return 'bg-rose-100 text-rose-700 font-bold rounded-none border-2 border-white'
 }
 }
 return null
 }

 const getTileContent = ({ date, view }) => {
 if (view === 'month') {
 const dateStr = date.toLocaleDateString('sv-SE')
 const att = attendances.find(a => a.session?.session_date === dateStr)
 if (att) {
 return (
 <div className="text-[10px] truncate w-full text-center mt-1 hidden sm:block">
 {att.session.topic}
 </div>
 )
 }
 }
 return null
 }

 const exportPDF = async () => {
 if (!selectedChild || attendances.length === 0) return
 const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
   import('jspdf'),
   import('jspdf-autotable')
 ])
 const doc = new jsPDF()

 const ekskulName = enrollments.find(e => e.id === selectedEkskul)?.name || 'Ekskul'

 const startY = await addKopSuratToPDF(doc, 'portrait')

 doc.setFontSize(16)
 doc.text(`Laporan Kehadiran Ekstrakurikuler`, 14, startY + 6)
 doc.setFontSize(12)
 doc.text(`Nama Anak: ${selectedChild.full_name}`, 14, startY + 14)
 doc.text(`Ekskul: ${ekskulName}`, 14, startY + 22)
 doc.text(`Persentase Kehadiran: ${summary.percentage}%`, 14, startY + 30)

 const tableData = attendances.map(att => [
 att.session?.session_date ? new Date(att.session.session_date).toLocaleDateString('id-ID') : '-',
 att.session?.topic || '-',
 att.status ? att.status.toUpperCase() : '-',
 att.notes || '-'
 ])

 autoTable(doc, {
 startY: startY + 36,
 head: [['Tanggal', 'Topik', 'Status', 'Catatan']],
 body: tableData,
 theme: 'grid',
 headStyles: { fillColor: [139, 92, 246] }
 })

 doc.save(`Kehadiran_${selectedChild.full_name.split(' ')[0]}_${ekskulName}.pdf`)
 }

 if (!selectedChild) {
 if (childrenLoading) {
 return (
 <div className="flex items-center justify-center py-20 text-pixel-lavender">
 <Loader2 className="w-8 h-8 animate-spin text-violet-500" />
 </div>
 )
 }
 return (
 <div className="bg-pixel-panel rounded-none p-12 text-center border border-violet-50 shadow-pixel-sm">
 <ClipboardCheck className="w-12 h-12 text-violet-200 mx-auto mb-4" />
 <p className="text-pixel-peach font-semibold mb-2">Data anak belum terhubung</p>
 <p className="text-pixel-lavender text-sm">Hubungi admin sekolah untuk menghubungkan akun Anda dengan data siswa.</p>
 </div>
 )
 }

 if (loading) {
 return (
 <div className="flex items-center justify-center py-20">
 <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
 </div>
 )
 }

 return (
 <div className="space-y-6">
 {/* Header & Filter */}
 <div className="bg-pixel-panel rounded-none p-6 shadow-pixel-sm border border-violet-50 flex flex-col md:flex-row md:items-center justify-between gap-4">
 <div>
 <h1 className="text-xl font-bold text-pixel-white flex items-center gap-2">
 <ClipboardCheck className="w-6 h-6 text-violet-500" />
 Rekap Kehadiran
 </h1>
 <p className="text-sm text-pixel-lavender mt-1">Pantau kehadiran anak di setiap ekstrakurikuler</p>
 </div>
 
 <div className="flex items-center gap-3 w-full md:w-auto">
 {enrollments.length > 0 && (
 <div className="flex-1 md:w-64">
 <Select value={selectedEkskul} onValueChange={setSelectedEkskul}>
 <SelectTrigger className="w-full bg-pixel-navy border-pixel-gray">
 <SelectValue placeholder="Pilih Ekskul" />
 </SelectTrigger>
 <SelectContent>
 {enrollments.map(e => (
 <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
 ))}
 </SelectContent>
 </Select>
 </div>
 )}
 <Button 
 onClick={exportPDF}
 disabled={attendances.length === 0 || attLoading}
 className="bg-violet-600 hover:bg-violet-700 text-white shrink-0"
 >
 <Download className="w-4 h-4 mr-2" />
 Unduh PDF
 </Button>
 </div>
 </div>

 {enrollments.length === 0 ? (
 <div className="bg-pixel-panel rounded-none p-12 text-center border border-violet-50 shadow-pixel-sm">
 <p className="text-pixel-lavender">Anak Anda belum terdaftar di ekskul apapun.</p>
 </div>
 ) : (
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
 {/* Stats */}
 <div className="lg:col-span-1 space-y-4">
 <div className="bg-pixel-panel rounded-none p-5 shadow-pixel-sm border border-violet-50 text-center">
 <h3 className="text-sm font-bold text-pixel-peach mb-2">Persentase Kehadiran</h3>
 {attLoading ? (
 <div className="h-12 flex items-center justify-center">
 <Loader2 className="w-6 h-6 animate-spin text-pixel-peach" />
 </div>
 ) : (
 <p className={`text-5xl font-extrabold ${summary.percentage >= 75 ? 'text-pixel-green' : summary.percentage >= 50 ? 'text-pixel-orange' : 'text-pixel-red'}`}>
 {summary.percentage}%
 </p>
 )}
 </div>
 
 <div className="bg-pixel-panel rounded-none p-5 shadow-pixel-sm border border-pixel-gray/40">
 <h3 className="text-sm font-bold text-pixel-peach mb-4">Statistik Total</h3>
 {attLoading ? (
 <div className="space-y-3">
 {[1,2,3,4].map(i => <div key={i} className="h-10 bg-pixel-panel-light border border-pixel-gray/30 rounded-none animate-pulse"></div>)}
 </div>
 ) : (
 <div className="space-y-3">
 <div className="flex justify-between items-center p-3 rounded-none bg-pixel-navy">
 <span className="text-sm text-pixel-peach font-medium">Total Sesi</span>
 <span className="font-bold text-pixel-white">{summary.total}</span>
 </div>
 <div className="flex justify-between items-center p-3 rounded-none bg-pixel-green/10 text-pixel-green">
 <span className="font-retro text-lg">Hadir</span>
 <span className="font-bold">{summary.hadir}</span>
 </div>
 <div className="flex justify-between items-center p-3 rounded-none bg-amber-50 text-amber-700">
 <span className="font-retro text-lg">Izin</span>
 <span className="font-bold">{summary.izin}</span>
 </div>
 <div className="flex justify-between items-center p-3 rounded-none bg-pixel-red/10 text-rose-700">
 <span className="font-retro text-lg">Alpha</span>
 <span className="font-bold">{summary.alpha}</span>
 </div>
 </div>
 )}
 </div>
 </div>

 {/* Calendar */}
 <div className="lg:col-span-2">
 <div className="bg-pixel-panel rounded-none p-4 sm:p-6 shadow-pixel-sm border border-violet-50 overflow-hidden">
 <h3 className="text-sm font-bold text-pixel-peach mb-4">Kalender Kehadiran</h3>
 {attLoading ? (
 <div className="h-64 flex items-center justify-center">
 <Loader2 className="w-8 h-8 text-violet-500 animate-spin" />
 </div>
 ) : (
 <div className="calendar-container w-full overflow-x-auto">
 <Calendar 
 className="w-full min-w-[300px] border-none font-sans"
 tileClassName={getTileClassName}
 tileContent={getTileContent}
 maxDate={new Date()}
 />
 </div>
 )}
 
 {/* Legend */}
 <div className="flex items-center justify-center gap-4 mt-6 pt-4 border-t border-slate-50 text-xs text-pixel-peach">
 <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-none bg-pixel-green/100"></span> Hadir</span>
 <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-none bg-amber-500"></span> Izin</span>
 <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-none bg-pixel-red/100"></span> Alpha</span>
 </div>
 </div>
 </div>
 </div>
 )}
 </div>
 )
}
