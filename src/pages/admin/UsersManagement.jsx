import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Plus, Upload, Trash2, Edit2, UserPlus,
  Users as UsersIcon, ShieldAlert, GraduationCap,
  UserCheck, Check, X, FileSpreadsheet, KeyRound, Download
} from 'lucide-react'
import ImportCSVModal from '../../components/import/ImportCSVModal'
import { auditLogService } from '../../utils/auditLogService'
import { useAuthStore } from '../../stores/authStore'
import { exportStudentAccountsToExcel } from '../../utils/studentAccountExport'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import { SmartToolbar } from '@/components/ui/SmartToolbar'
import { InlineEditCell } from '@/components/ui/InlineEditCell'
import { StickyTable } from '@/components/ui/StickyTable'
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll'
import { useRowSelection } from '@/hooks/useRowSelection'



export default function UsersManagement() {
 const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState('siswa')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterGender, setFilterGender] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [bulkClassInput, setBulkClassInput] = useState('')
  const [bulkProcessing, setBulkProcessing] = useState(false)
  const [loading, setLoading] = useState(false)
 const [errorMsg, setErrorMsg] = useState('')
 const [successMsg, setSuccessMsg] = useState('')

 // Data States
 const [students, setStudents] = useState([])
 const [studentMaster, setStudentMaster] = useState([])
 const [coaches, setCoaches] = useState([])
 const [parents, setParents] = useState([])
 const [allUsers, setAllUsers] = useState([])

 // Modal States
 const [isStudentModalOpen, setIsStudentModalOpen] = useState(false)
 const [isMasterModalOpen, setIsMasterModalOpen] = useState(false)
 const [isUserModalOpen, setIsUserModalOpen] = useState(false)
 const [isImportModalOpen, setIsImportModalOpen] = useState(false)
 const [selectedStudent, setSelectedStudent] = useState(null)
 const [selectedMaster, setSelectedMaster] = useState(null)
 const [selectedUser, setSelectedUser] = useState(null)
 const [userSubmitLoading, setUserSubmitLoading] = useState(false)
 const [userModalError, setUserModalError] = useState('')

 // Standardize & Export Accounts State
 const [isStandardizeModalOpen, setIsStandardizeModalOpen] = useState(false)
 const [standardizeLoading, setStandardizeLoading] = useState(false)
 const [selectedClassExport, setSelectedClassExport] = useState('all')
 const [standardizeResult, setStandardizeResult] = useState(null)
 const [standardizeError, setStandardizeError] = useState('')

 // Form States - Student
 const [studentForm, setStudentForm] = useState({
 nis: '',
 full_name: '',
 class: '',
 gender: 'Laki-laki',
 phone: '',
 email: '',
 password: ''
 })

 // Form States - Student Master
 const [masterForm, setMasterForm] = useState({
 nis: '',
 full_name: '',
 class: '',
 gender: 'Laki-laki',
 phone: ''
 })

 // Form States - User (Coach/Parent/Admin)
 const [userForm, setUserForm] = useState({
 email: '',
 password: '',
 full_name: '',
 role: 'coach',
 student_id: ''
 })

 useEffect(() => {
 fetchData()
 }, [])

 const fetchData = async () => {
 setLoading(true)
 setErrorMsg('')
 try {
 const [studentsRes, usersRes, masterRes] = await Promise.all([
   supabase
     .from('students')
     .select(`
       *,
       users:users!student_id (id, email)
     `)
     .order('full_name', { ascending: true }),
   supabase
     .from('users')
     .select(`
       *,
       students:student_id (full_name, class)
     `)
     .order('role', { ascending: true }),
   supabase
     .from('student_master')
     .select('*')
     .order('full_name', { ascending: true })
     .then(res => res)
     .catch(() => ({ data: [], error: null }))
 ])

 if (studentsRes.error) throw studentsRes.error
 if (usersRes.error) throw usersRes.error

 setStudents(studentsRes.data || [])
 setAllUsers(usersRes.data || [])
 setCoaches(usersRes.data?.filter(u => u.role === 'coach') || [])
 setParents(usersRes.data?.filter(u => u.role === 'parent') || [])

 if (masterRes?.data) {
   setStudentMaster(masterRes.data)
 }
 } catch (err) {
 console.error(err)
 setErrorMsg('Gagal mengambil data dari database: ' + err.message)
 } finally {
 setLoading(false)
 }
 }

 // --- STUDENT CRUD FUNCTIONS ---
 const [studentSubmitLoading, setStudentSubmitLoading] = useState(false)
 const [studentModalError, setStudentModalError] = useState('')

 const handleOpenStudentModal = (student = null) => {
 if (student) {
 const associatedUser = student.users?.[0]
 setSelectedStudent(student)
 setStudentForm({
 nis: student.nis,
 full_name: student.full_name,
 class: student.class,
 gender: student.gender || 'Laki-laki',
 phone: student.phone || '',
 email: associatedUser?.email || '',
 password: ''
 })
 } else {
 setSelectedStudent(null)
 setStudentForm({
 nis: '',
 full_name: '',
 class: '',
 gender: 'Laki-laki',
 phone: '',
 email: '',
 password: ''
 })
 }
 setStudentModalError('')
  setIsStudentModalOpen(true)
 }

 // Helper: timeout wrapper untuk operasi asinkron
 const withTimeout = (promise, ms = 30000, errorMsg = null) =>
  Promise.race([
   promise,
   new Promise((_, reject) =>
    setTimeout(() => reject(new Error(errorMsg || `Permintaan memakan waktu lebih dari ${ms / 1000} detik. Periksa koneksi internet Anda.`)), ms)
   )
  ])

 const handleStudentSubmit = async (e) => {
  e.preventDefault()
  setStudentModalError('')
  setErrorMsg('')
  setSuccessMsg('')
  setStudentSubmitLoading(true)
  try {
   const toTitleCase = (str) => {
    return str
     .toLowerCase()
     .split(' ')
     .map(word => word.charAt(0).toUpperCase() + word.slice(1))
     .join(' ');
   }

   const cleanName = toTitleCase(studentForm.full_name.trim())
   const cleanEmail = studentForm.email.toLowerCase().trim()

   if (selectedStudent) {
    // Edit Mode
    const { error } = await withTimeout(
     supabase
      .from('students')
      .update({
       nis: studentForm.nis.trim(),
       full_name: cleanName,
       class: studentForm.class.trim(),
       gender: studentForm.gender,
       phone: studentForm.phone.trim()
      })
      .eq('id', selectedStudent.id)
    )
    if (error) throw error

    const associatedUser = selectedStudent.users?.[0]
    if (associatedUser) {
     if (associatedUser.email !== cleanEmail || (studentForm.password && studentForm.password.length >= 6)) {
      const { error: uErr } = await withTimeout(
       supabase.rpc('admin_update_user', {
        p_user_id: associatedUser.id,
        p_email: cleanEmail,
        p_password: studentForm.password || null,
        p_full_name: cleanName,
        p_student_id: selectedStudent.id
       })
      )
      if (uErr) throw uErr
     }
    } else if (cleanEmail) {
     if (!studentForm.password || studentForm.password.length < 6) {
      throw new Error('Password minimal 6 karakter diperlukan untuk membuat akun baru.')
     }
     const { error: uErr } = await withTimeout(
      supabase.rpc('admin_create_user', {
       p_email: cleanEmail,
       p_password: studentForm.password,
       p_full_name: cleanName,
       p_role: 'student',
       p_student_id: selectedStudent.id
      })
     )
     if (uErr) throw uErr
    }

    try {
     await withTimeout(
      auditLogService.logEvent(
       user?.id, user?.email,
       'UPDATE_STUDENT',
       `Memperbarui data siswa: ${cleanName}`,
       {
        targetTable: 'students',
        targetId: selectedStudent.id,
        beforeState: {
         nis: selectedStudent.nis,
         full_name: selectedStudent.full_name,
         class: selectedStudent.class,
         gender: selectedStudent.gender,
         phone: selectedStudent.phone
        },
        afterState: {
         nis: studentForm.nis.trim(),
         full_name: cleanName,
         class: studentForm.class.trim(),
         gender: studentForm.gender,
         phone: studentForm.phone.trim()
        }
       }
      ),
      4000
     )
    } catch (logErr) {
     console.warn('Audit log error (non-fatal):', logErr)
    }

    setSuccessMsg('Berhasil memperbarui data siswa.')
    setIsStudentModalOpen(false)
    fetchData()
   } else {
    // Insert Mode
    const existingNis = students.find(s => s.nis?.trim() === studentForm.nis.trim())
    if (existingNis) {
     throw new Error(`NIS "${studentForm.nis.trim()}" sudah digunakan oleh siswa ${existingNis.full_name}.`)
    }

    if (cleanEmail) {
     const existingEmail = allUsers.find(u => u.email?.toLowerCase().trim() === cleanEmail)
     if (existingEmail) {
      throw new Error(`Email "${cleanEmail}" sudah digunakan akun lain.`)
     }
     if (!studentForm.password || studentForm.password.length < 6) {
      throw new Error('Password minimal 6 karakter diperlukan untuk membuat akun login siswa.')
     }
    }

    let newStudent = null
    try {
     const { data: createdStudent, error: sErr } = await withTimeout(
      supabase
       .from('students')
       .insert([{
        nis: studentForm.nis.trim(),
        full_name: cleanName,
        class: studentForm.class.trim(),
        gender: studentForm.gender,
        phone: studentForm.phone.trim()
       }])
       .select()
       .single(),
      30000,
      'Gagal menyimpan data siswa: server tidak merespons (timeout).'
     )
     if (sErr) throw sErr
     newStudent = createdStudent

     if (cleanEmail) {
      const { error: uErr } = await withTimeout(
       supabase.rpc('admin_create_user', {
        p_email: cleanEmail,
        p_password: studentForm.password,
        p_full_name: cleanName,
        p_role: 'student',
        p_student_id: newStudent.id
       }),
       30000,
       'Gagal membuat akun login siswa: proses server timeout.'
      )
      if (uErr) throw uErr
     }
    } catch (createErr) {
     // Rollback orphaned student if account creation failed
     if (newStudent?.id) {
      try {
       await supabase.from('students').delete().eq('id', newStudent.id)
      } catch (rbErr) {
       console.warn('Rollback student error:', rbErr)
      }
     }
     throw createErr
    }

    try {
     await withTimeout(
      auditLogService.logEvent(
       user?.id, user?.email,
       'CREATE_STUDENT',
       `Menambah siswa baru: ${cleanName}`,
       { targetTable: 'students', targetId: newStudent.id, beforeState: null, afterState: newStudent }
      ),
      5000
     )
    } catch (logErr) {
     console.warn('Audit log error (non-fatal):', logErr)
    }

    setSuccessMsg('Berhasil menambahkan siswa baru.')
    setIsStudentModalOpen(false)
    fetchData()
   }
  } catch (err) {
   let msg = err.message || 'Terjadi kesalahan sistem saat menyimpan data.'
   if (msg.includes('duplicate key') && (msg.includes('students_nis_key') || msg.includes('nis'))) {
    msg = `NIS "${studentForm.nis}" sudah terdaftar dalam sistem.`
   } else if (msg.includes('already registered') || msg.includes('sudah terdaftar')) {
    msg = `Email "${studentForm.email}" sudah digunakan akun lain.`
   }
   setStudentModalError(msg)
  } finally {
   setStudentSubmitLoading(false)
  }
 }

 const handleStudentDelete = async (student) => {
 if (!confirm(`Apakah Anda yakin ingin menghapus siswa "${student.full_name}"? Ini juga akan menghapus akun login dan semua data absensi/nilai terkait.`)) return
 setErrorMsg('')
 try {
 const associatedUser = student.users?.[0]
 if (associatedUser) {
 // Clean delete from auth
 const { error: uErr } = await supabase.rpc('admin_delete_user', {
 p_user_id: associatedUser.id
 })
 if (uErr) throw uErr
 }

 const { error: sErr } = await supabase
 .from('students')
 .delete()
 .eq('id', student.id)
 if (sErr) throw sErr

 // Log dengan target_id null karena tidak bisa di-revert otomatis (auth sudah terhapus)
 await auditLogService.logEvent(
 user?.id, user?.email,
 'DELETE_STUDENT',
 `Menghapus siswa: ${student.full_name} (${student.nis})`,
 {
   targetTable: 'students',
   targetId: null,
   beforeState: {
     id: student.id,
     nis: student.nis,
     full_name: student.full_name,
     class: student.class,
     gender: student.gender,
     phone: student.phone
   },
   afterState: null
 }
 )
 setSuccessMsg('Berhasil menghapus data siswa dan akun login terkait.')
 fetchData()
 } catch (err) {
 setErrorMsg(err.message)
 }
 }

 // --- STUDENT MASTER CRUD FUNCTIONS ---
 const handleOpenMasterModal = (m = null) => {
   if (m) {
     setSelectedMaster(m)
     setMasterForm({
       nis: m.nis,
       full_name: m.full_name,
       class: m.class,
       gender: m.gender || 'Laki-laki',
       phone: m.phone || ''
     })
   } else {
     setSelectedMaster(null)
     setMasterForm({
       nis: '',
       full_name: '',
       class: '',
       gender: 'Laki-laki',
       phone: ''
     })
   }
   setIsMasterModalOpen(true)
 }

 const handleMasterSubmit = async (e) => {
   e.preventDefault()
   setErrorMsg('')
   setSuccessMsg('')
   try {
     const toTitleCase = (str) => {
       return str
         .toLowerCase()
         .split(' ')
         .map(word => word.charAt(0).toUpperCase() + word.slice(1))
         .join(' ');
     }
     const cleanName = toTitleCase(masterForm.full_name.trim())

     if (selectedMaster) {
       // Edit Mode
       const { error } = await supabase
         .from('student_master')
         .update({
           full_name: cleanName,
           class: masterForm.class.trim(),
           gender: masterForm.gender,
           phone: masterForm.phone.trim()
         })
         .eq('nis', selectedMaster.nis)
       if (error) throw error

       await auditLogService.logEvent(
         user?.id, user?.email,
         'UPDATE_STUDENT_MASTER',
         `Memperbarui data acuan siswa: ${cleanName}`,
         {
           targetTable: 'student_master',
           targetId: selectedMaster.id,
           beforeState: { nis: selectedMaster.nis, full_name: selectedMaster.full_name, class: selectedMaster.class, gender: selectedMaster.gender, phone: selectedMaster.phone },
           afterState: { nis: masterForm.nis.trim(), full_name: cleanName, class: masterForm.class.trim(), gender: masterForm.gender, phone: masterForm.phone.trim() }
         }
       )
       setSuccessMsg('Berhasil memperbarui data acuan siswa.')
     } else {
       // Insert Mode
       const { data: newMaster, error } = await supabase
         .from('student_master')
         .insert([{
           nis: masterForm.nis.trim(),
           full_name: cleanName,
           class: masterForm.class.trim(),
           gender: masterForm.gender,
           phone: masterForm.phone.trim()
         }])
         .select()
         .single()
       if (error) throw error

       await auditLogService.logEvent(
         user?.id, user?.email,
         'CREATE_STUDENT_MASTER',
         `Menambah data acuan siswa: ${cleanName}`,
         { targetTable: 'student_master', targetId: newMaster.id, beforeState: null, afterState: newMaster }
       )
       setSuccessMsg('Berhasil menambahkan data acuan siswa.')
     }
     setIsMasterModalOpen(false)
     fetchData()
   } catch (err) {
     setErrorMsg(err.message)
   }
 }

 const handleMasterDelete = async (m) => {
   if (!confirm(`Apakah Anda yakin ingin menghapus siswa master "${m.full_name}" dari data acuan? Ini tidak menghapus akun siswa yang sudah terdaftar.`)) return
   setErrorMsg('')
   try {
     const { data: masterData } = await supabase
       .from('student_master')
       .select('*')
       .eq('nis', m.nis)
       .single()

     const { error } = await supabase
       .from('student_master')
       .delete()
       .eq('nis', m.nis)
     if (error) throw error

     await auditLogService.logEvent(
       user?.id, user?.email,
       'DELETE_STUDENT_MASTER',
       `Menghapus data acuan siswa: ${m.full_name}`,
       { targetTable: 'student_master', targetId: masterData?.id || null, beforeState: masterData, afterState: null }
     )
     setSuccessMsg('Berhasil menghapus data acuan siswa.')
     fetchData()
   } catch (err) {
     setErrorMsg(err.message)
   }
 }

  // --- STANDARDIZE & EXPORT STUDENT ACCOUNTS ---
  const uniqueStudentClasses = Array.from(new Set(students.map(s => s.class).filter(Boolean))).sort()

  const handleRunStandardization = async () => {
    setStandardizeLoading(true)
    setStandardizeError('')
    setStandardizeResult(null)
    try {
      const { data, error } = await withTimeout(
        supabase.rpc('admin_batch_standardize_student_accounts'),
        60000,
        'Waktu proses standarisasi habis. Silakan periksa koneksi atau coba beberapa saat lagi.'
      )

      if (error) throw error

      const accounts = data || []
      setStandardizeResult(accounts)

      // Otomatis ekspor ke file Excel
      exportStudentAccountsToExcel(accounts, selectedClassExport)

      try {
        await auditLogService.logEvent(
          user?.id, user?.email,
          'BATCH_STANDARDIZE_STUDENTS',
          `Standarisasi massal akun siswa dan ekspor Excel (${accounts.length} akun)`,
          { totalAccounts: accounts.length, targetClass: selectedClassExport }
        )
      } catch (logErr) {
        console.warn('Audit log error:', logErr)
      }

      setSuccessMsg(`Berhasil men-standarisasi ${accounts.length} akun siswa dan mengunduh file Excel!`)
      fetchData()
    } catch (err) {
      console.error('Error standardizing accounts:', err)
      setStandardizeError(err.message || 'Gagal menjalankan standarisasi akun.')
    } finally {
      setStandardizeLoading(false)
    }
  }

  const handleDirectExportExcel = () => {
    try {
      if (!students || students.length === 0) {
        soundManager.playBlip()
        toast.info('Belum ada data siswa di database.')
        return
      }

      const mappedAccounts = students.map((s) => ({
        nis: s.nis,
        full_name: s.full_name,
        class: s.class,
        email: s.users?.[0]?.email || `${s.nis}@siswa.globalmadani.sch.id`,
        default_password: 'gm123456',
        status: s.users?.length > 0 ? 'Sudah Ada Akun' : 'Perlu Dibuatkan'
      }))

      exportStudentAccountsToExcel(mappedAccounts, selectedClassExport)
      soundManager.playCoin()
      const msg = `File Excel akun siswa (${selectedClassExport === 'all' ? 'Semua Kelas' : 'Kelas ' + selectedClassExport}) berhasil diunduh.`
      setSuccessMsg(msg)
      toast.success(msg, 'Ekspor Selesai')
    } catch (err) {
      soundManager.playError()
      toast.error('Gagal mengunduh file Excel: ' + err.message)
    }
  }

 // --- USER CRUD FUNCTIONS (Coaches, Parents, Admins) ---
  const handleOpenUserModal = (roleOrUser = 'coach', isEdit = false) => {
    setUserModalError('')
    if (isEdit && roleOrUser && typeof roleOrUser === 'object') {
      setSelectedUser(roleOrUser)
      setUserForm({
        email: roleOrUser.email,
        password: '',
        full_name: roleOrUser.full_name,
        role: roleOrUser.role,
        student_id: roleOrUser.student_id || ''
      })
    } else {
      setSelectedUser(null)
      setUserForm({
        email: '',
        password: '',
        full_name: '',
        role: typeof roleOrUser === 'string' ? roleOrUser : 'coach',
        student_id: ''
      })
    }
    setIsUserModalOpen(true)
  }

  const handleUserSubmit = async (e) => {
    e.preventDefault()
    setUserModalError('')
    setErrorMsg('')
    setSuccessMsg('')
    setUserSubmitLoading(true)
    try {
      if (selectedUser) {
        // Mode Edit User
        const { error } = await withTimeout(
          supabase.rpc('admin_update_user', {
            p_user_id: selectedUser.id,
            p_email: userForm.email.toLowerCase().trim(),
            p_password: userForm.password || null,
            p_full_name: userForm.full_name.trim(),
            p_student_id: userForm.role === 'parent' || userForm.role === 'student' ? userForm.student_id || null : null
          })
        )

        if (error) throw error

        // Jika role parent, sinkronisasi data/nama di tabel public.parents
        if (userForm.role === 'parent') {
          const { data: existingParent } = await withTimeout(
            supabase
              .from('parents')
              .select('id')
              .eq('student_id', selectedUser.student_id)
              .limit(1)
          )

          if (existingParent && existingParent.length > 0) {
            await withTimeout(
              supabase
                .from('parents')
                .update({
                  full_name: userForm.full_name.trim(),
                  student_id: userForm.student_id || null
                })
                .eq('id', existingParent[0].id)
            )
          } else if (userForm.student_id) {
            await withTimeout(
              supabase
                .from('parents')
                .insert([{
                  student_id: userForm.student_id,
                  full_name: userForm.full_name.trim(),
                  relationship: 'Orang Tua'
                }])
            )
          }
        }

        try {
          await withTimeout(
            auditLogService.logEvent(
              user?.id, user?.email,
              'UPDATE_USER',
              `Memperbarui akun ${userForm.role}: ${userForm.full_name}`,
              {
                targetTable: 'users',
                targetId: selectedUser.id,
                beforeState: {
                  email: selectedUser.email,
                  full_name: selectedUser.full_name,
                  role: selectedUser.role
                },
                afterState: {
                  email: userForm.email.toLowerCase().trim(),
                  full_name: userForm.full_name.trim(),
                  role: userForm.role
                }
              }
            ),
            4000
          )
        } catch (logErr) {
          console.warn('Audit log error (non-fatal):', logErr)
        }
        setSuccessMsg(`Berhasil memperbarui data akun ${userForm.role}.`)
      } else {
        // Mode Create User
        const { data, error } = await withTimeout(
          supabase.rpc('admin_create_user', {
            p_email: userForm.email.toLowerCase().trim(),
            p_password: userForm.password,
            p_full_name: userForm.full_name.trim(),
            p_role: userForm.role,
            p_student_id: userForm.role === 'parent' || userForm.role === 'student' ? userForm.student_id || null : null
          })
        )

        if (error) throw error

        if (userForm.role === 'parent' && userForm.student_id) {
          try {
            await withTimeout(
              supabase
                .from('parents')
                .insert([{
                  student_id: userForm.student_id,
                  full_name: userForm.full_name.trim(),
                  relationship: 'Orang Tua'
                }]),
              5000
            )
          } catch (pErr) {
            console.warn('Gagal sinkron ke tabel parents:', pErr.message)
          }
        }

        try {
          await withTimeout(
            auditLogService.logEvent(
              user?.id, user?.email,
              'CREATE_USER',
              `Membuat akun ${userForm.role}: ${userForm.full_name}`,
              {
                targetTable: 'users',
                targetId: data,
                beforeState: null,
                afterState: {
                  email: userForm.email.toLowerCase().trim(),
                  full_name: userForm.full_name.trim(),
                  role: userForm.role
                }
              }
            ),
            4000
          )
        } catch (logErr) {
          console.warn('Audit log error (non-fatal):', logErr)
        }
        setSuccessMsg(`Berhasil membuat akun ${userForm.role} baru dengan ID: ${data}`)
      }
      setIsUserModalOpen(false)
      fetchData()
    } catch (err) {
      let msg = err.message || 'Terjadi kesalahan sistem saat menyimpan user.'
      if (msg.includes('already registered') || msg.includes('sudah terdaftar')) {
        msg = `Email "${userForm.email}" sudah digunakan akun lain.`
      }
      setUserModalError(msg)
    } finally {
      setUserSubmitLoading(false)
    }
  }

 const handleUserDelete = async (id, email) => {
 if (email === 'admin@sekolah.com') {
   soundManager.playError()
   toast.warning('Akun administrator utama tidak dapat dihapus.')
   return
 }
 if (!confirm('Apakah Anda yakin ingin menghapus akun pengguna ini? Data autentikasi Supabase terkait juga akan terpengaruh.')) return
 setErrorMsg('')
 try {
 const { error } = await supabase.rpc('admin_delete_user', {
 p_user_id: id
 })
 if (error) throw error

 // Log dengan target_id null karena tidak bisa di-revert otomatis (auth Supabase terhapus)
 await auditLogService.logEvent(
 user?.id, user?.email,
 'DELETE_USER',
 `Menghapus akun pengguna: ${email}`,
 {
   targetTable: 'users',
   targetId: null,
   beforeState: { id, email },
   afterState: null
 }
 )
 setSuccessMsg('Berhasil menghapus akun pengguna.')
 fetchData()
 } catch (err) {
 setErrorMsg(err.message)
 }
 }

  // Inline Edit Handlers
  const handleInlineStudentUpdate = async (studentId, field, newValue) => {
    setErrorMsg('')
    try {
      const current = students.find((s) => s.id === studentId)
      const { error } = await supabase
        .from('students')
        .update({ [field]: newValue })
        .eq('id', studentId)
      if (error) throw error

      await auditLogService.logEvent(
        user?.id,
        user?.email,
        'UPDATE_STUDENT',
        `Mengubah ${field} siswa ${current?.full_name || studentId}`,
        {
          targetTable: 'students',
          targetId: studentId,
          beforeState: { [field]: current?.[field] },
          afterState: { [field]: newValue },
        }
      )

      setStudents((prev) =>
        prev.map((s) => (s.id === studentId ? { ...s, [field]: newValue } : s))
      )
      toast.success('Data siswa diperbarui')
    } catch (err) {
      setErrorMsg(err.message)
      throw err
    }
  }

  const handleInlineMasterUpdate = async (nis, field, newValue) => {
    setErrorMsg('')
    try {
      const { error } = await supabase
        .from('student_master')
        .update({ [field]: newValue })
        .eq('nis', nis)
      if (error) throw error

      setStudentMaster((prev) =>
        prev.map((m) => (m.nis === nis ? { ...m, [field]: newValue } : m))
      )
      toast.success('Data master diperbarui')
    } catch (err) {
      setErrorMsg(err.message)
      throw err
    }
  }

  const handleInlineUserUpdate = async (userId, newName) => {
    setErrorMsg('')
    try {
      const { error } = await supabase
        .from('users')
        .update({ full_name: newName })
        .eq('id', userId)
      if (error) throw error

      setCoaches((prev) => prev.map((c) => (c.id === userId ? { ...c, full_name: newName } : c)))
      setParents((prev) => prev.map((p) => (p.id === userId ? { ...p, full_name: newName } : p)))
      setAllUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, full_name: newName } : u)))
      toast.success('Nama pengguna diperbarui')
    } catch (err) {
      setErrorMsg(err.message)
      throw err
    }
  }

  // Bulk Action Handlers
  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return
    if (!confirm(`Yakin ingin menghapus ${ids.length} data terpilih?`)) return
    setBulkProcessing(true)
    setErrorMsg('')
    try {
      if (activeTab === 'siswa') {
        const { error } = await supabase.from('students').delete().in('id', ids)
        if (error) throw error
      } else if (activeTab === 'master') {
        const { error } = await supabase.from('student_master').delete().in('nis', ids)
        if (error) throw error
      } else if (activeTab === 'pelatih' || activeTab === 'parent') {
        for (const id of ids) {
          const { error } = await supabase.rpc('admin_delete_user', { p_user_id: id })
          if (error) throw error
        }
      }
      toast.success(`${ids.length} data berhasil dihapus`)
      clearSelection()
      fetchData()
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBulkProcessing(false)
    }
  }

  const handleBulkClassUpdate = async () => {
    const ids = Array.from(selectedIds)
    const nextClass = bulkClassInput.trim()
    if (ids.length === 0 || !nextClass) return
    setBulkProcessing(true)
    setErrorMsg('')
    try {
      const table = activeTab === 'siswa' ? 'students' : 'student_master'
      const keyCol = activeTab === 'siswa' ? 'id' : 'nis'
      const { error } = await supabase
        .from(table)
        .update({ class: nextClass })
        .in(keyCol, ids)
      if (error) throw error

      toast.success(`Kelas ${ids.length} data diubah menjadi ${nextClass}`)
      setBulkClassInput('')
      clearSelection()
      fetchData()
    } catch (err) {
      setErrorMsg(err.message)
    } finally {
      setBulkProcessing(false)
    }
  }

  // Unique classes for filter dropdown
  const availableClasses = useMemo(() => {
    const source = activeTab === 'master' ? studentMaster : students
    return Array.from(new Set(source.map((s) => s.class).filter(Boolean))).sort()
  }, [activeTab, students, studentMaster])

  // Filter Data berdasarkan Search & Filter
  const q = searchQuery.toLowerCase()

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchSearch =
        !q ||
        s.full_name?.toLowerCase().includes(q) ||
        s.nis?.includes(searchQuery) ||
        s.class?.toLowerCase().includes(q)
      const matchClass = !filterClass || s.class === filterClass
      const matchGender = !filterGender || s.gender === filterGender
      return matchSearch && matchClass && matchGender
    })
  }, [students, q, searchQuery, filterClass, filterGender])

  const filteredStudentMaster = useMemo(() => {
    return studentMaster.filter((m) => {
      const matchSearch =
        !q ||
        m.full_name?.toLowerCase().includes(q) ||
        m.nis?.includes(searchQuery) ||
        m.class?.toLowerCase().includes(q)
      const matchClass = !filterClass || m.class === filterClass
      const matchGender = !filterGender || m.gender === filterGender
      return matchSearch && matchClass && matchGender
    })
  }, [studentMaster, q, searchQuery, filterClass, filterGender])

  const filteredCoaches = useMemo(() => {
    return coaches.filter(
      (c) =>
        !q ||
        c.full_name?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q)
    )
  }, [coaches, q])

  const filteredParents = useMemo(() => {
    return parents.filter(
      (p) =>
        !q ||
        p.full_name?.toLowerCase().includes(q) ||
        p.email?.toLowerCase().includes(q) ||
        p.students?.full_name?.toLowerCase().includes(q)
    )
  }, [parents, q])

  const filteredAllUsers = useMemo(() => {
    return allUsers.filter((u) => {
      const matchSearch =
        !q ||
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q)
      const matchRole = !filterRole || u.role === filterRole
      return matchSearch && matchRole
    })
  }, [allUsers, q, filterRole])

  // Active tab items & total for SmartToolbar + InfiniteScroll + Selection
  const activeTabConfig = useMemo(() => {
    switch (activeTab) {
      case 'siswa':
        return { items: filteredStudents, total: students.length, getId: (s) => s.id }
      case 'master':
        return { items: filteredStudentMaster, total: studentMaster.length, getId: (m) => m.nis }
      case 'pelatih':
        return { items: filteredCoaches, total: coaches.length, getId: (c) => c.id }
      case 'parent':
        return { items: filteredParents, total: parents.length, getId: (p) => p.id }
      default:
        return { items: filteredAllUsers, total: allUsers.length, getId: (u) => u.id }
    }
  }, [
    activeTab,
    filteredStudents, students.length,
    filteredStudentMaster, studentMaster.length,
    filteredCoaches, coaches.length,
    filteredParents, parents.length,
    filteredAllUsers, allUsers.length,
  ])

  const {
    visibleItems,
    visibleCount,
    totalCount,
    hasMore,
    loadMore,
    showAll,
    sentinelRef,
  } = useInfiniteScroll(activeTabConfig.items, {
    pageSize: 30,
    resetDeps: [activeTab, searchQuery, filterClass, filterGender, filterRole],
  })

  const {
    selectedIds,
    selectedCount,
    isAllSelected,
    toggleRow,
    toggleAll,
    clearSelection,
    isSelected,
  } = useRowSelection(activeTabConfig.items, activeTabConfig.getId, [
    activeTab,
    searchQuery,
    filterClass,
    filterGender,
    filterRole,
  ])

  const activeFilters = useMemo(() => {
    const chips = []
    if ((activeTab === 'siswa' || activeTab === 'master') && filterClass) {
      chips.push({ key: 'class', label: 'Kelas', value: filterClass, onRemove: () => setFilterClass('') })
    }
    if ((activeTab === 'siswa' || activeTab === 'master') && filterGender) {
      chips.push({ key: 'gender', label: 'Gender', value: filterGender, onRemove: () => setFilterGender('') })
    }
    if (activeTab === 'semua' && filterRole) {
      chips.push({ key: 'role', label: 'Role', value: filterRole, onRemove: () => setFilterRole('') })
    }
    return chips
  }, [activeTab, filterClass, filterGender, filterRole])

  const handleResetFilters = () => {
    setSearchQuery('')
    setFilterClass('')
    setFilterGender('')
    setFilterRole('')
  }

 return (
 <div className="space-y-6">
 {/* Alert Status */}
 {errorMsg && (
 <div className="p-4 bg-pixel-red/10 border-3 border-pixel-red rounded-none text-pixel-red text-sm flex items-start gap-3 animate-pulse">
 <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
 <div>
 <span className="font-semibold">Terjadi Kesalahan: </span>
 {errorMsg}
 </div>
 </div>
 )}
 {successMsg && (
 <div className="p-4 bg-pixel-green/15 border-3 border-pixel-green rounded-none text-pixel-green text-sm flex items-start gap-3">
 <Check className="w-5 h-5 flex-shrink-0 mt-0.5" />
 <div>
 <span className="font-semibold">Sukses: </span>
 {successMsg}
 </div>
 </div>
 )}

 {/* Header Panel */}
 <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-pixel-panel p-6 rounded-none border border-pixel-gray/30 shadow-pixel-sm">
 <div>
 <h1 className="font-pixel text-xs pixel-text-shadow leading-loose text-pixel-white">Manajemen Pengguna</h1>
 <p className="text-pixel-lavender text-sm">Kelola data siswa, pelatih, wali murid, dan akun sistem Anda.</p>
 </div>
 <div className="flex gap-2 w-full sm:w-auto">
 {activeTab === 'siswa' && (
 <>
 <Button onClick={() => setIsImportModalOpen(true)} variant="outline" className="gap-2 flex-1 sm:flex-none">
 <Upload className="w-4 h-4" /> Import Excel/CSV
 </Button>
 <Button onClick={() => handleOpenStudentModal()} className="gap-2 flex-1 sm:flex-none">
 <Plus className="w-4 h-4" /> Siswa Baru
 </Button>
 <Button onClick={() => handleOpenUserModal('student')} className="gap-2 flex-1 sm:flex-none" variant="secondary">
 <UserPlus className="w-4 h-4" /> Buat Akun Login Siswa
 </Button>
 <Button 
   onClick={() => { setIsStandardizeModalOpen(true); setStandardizeResult(null); setStandardizeError(''); }} 
   variant="outline" 
   className="gap-2 flex-1 sm:flex-none border-pixel-yellow text-pixel-yellow hover:bg-pixel-yellow/15"
 >
   <KeyRound className="w-4 h-4" /> Reset Akun & Ekspor Excel
 </Button>
 </>
 )}
 {activeTab === 'master' && (
 <>
 <Button onClick={() => setIsImportModalOpen(true)} variant="outline" className="gap-2 flex-1 sm:flex-none">
 <Upload className="w-4 h-4" /> Import Excel/CSV
 </Button>
 <Button onClick={() => handleOpenMasterModal()} className="gap-2 flex-1 sm:flex-none">
 <Plus className="w-4 h-4" /> Master Siswa
 </Button>
 </>
 )}
 {activeTab === 'pelatih' && (
 <Button onClick={() => handleOpenUserModal('coach')} className="gap-2 w-full sm:w-auto">
 <UserPlus className="w-4 h-4" /> Pelatih Baru
 </Button>
 )}
 {activeTab === 'parent' && (
 <Button onClick={() => handleOpenUserModal('parent')} className="gap-2 w-full sm:w-auto">
 <UserPlus className="w-4 h-4" /> Wali Murid Baru
 </Button>
 )}
 </div>
 </div>

 {/* Tabs Navigasi */}
 <div className="flex border-b border-pixel-gray gap-2">
 {[
 { id: 'siswa', label: 'Data Siswa', icon: GraduationCap },
 { id: 'master', label: 'Master Siswa', icon: FileSpreadsheet },
 { id: 'pelatih', label: 'Pelatih', icon: UserCheck },
 { id: 'parent', label: 'Wali Murid', icon: UsersIcon },
 { id: 'semua', label: 'Semua Akun', icon: ShieldAlert }
 ].map(tab => {
 const Icon = tab.icon
 const isActive = activeTab === tab.id
 return (
 <button
 key={tab.id}
 onClick={() => { setActiveTab(tab.id); setErrorMsg(''); setSuccessMsg(''); }}
 className={`flex items-center gap-2 px-4 py-3 font-retro text-lg border-b-2 -mb-px ${
 isActive 
 ? 'border-primary text-primary' 
 : 'border-transparent text-pixel-lavender hover:text-pixel-peach hover:border-slate-300'
 }`}
 >
 <Icon className="w-4 h-4" />
 {tab.label}
 </button>
 )
 })}
 </div>

      {/* Smart Toolbar */}
      <SmartToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={
          activeTab === 'siswa' || activeTab === 'master'
            ? 'Cari nama siswa, NIS, atau kelas...'
            : activeTab === 'parent'
              ? 'Cari nama wali murid, email, atau nama anak...'
              : 'Cari nama, email, atau role...'
        }
        totalCount={activeTabConfig.total}
        filteredCount={activeTabConfig.items.length}
        activeFilters={activeFilters}
        onResetFilters={handleResetFilters}
        selectedCount={activeTab !== 'semua' ? selectedCount : 0}
        onClearSelection={clearSelection}
        filters={
          <>
            {(activeTab === 'siswa' || activeTab === 'master') && (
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
                  aria-label="Filter Gender"
                  value={filterGender}
                  onChange={(e) => setFilterGender(e.target.value)}
                  className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Semua Gender</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </>
            )}
            {activeTab === 'semua' && (
              <select
                aria-label="Filter Role"
                value={filterRole}
                onChange={(e) => setFilterRole(e.target.value)}
                className="h-10 rounded-none border border-pixel-gray/50 bg-pixel-navy/70 px-3 py-1.5 text-sm font-retro text-pixel-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Semua Role</option>
                <option value="admin">Admin</option>
                <option value="coach">Pelatih</option>
                <option value="parent">Wali Murid</option>
                <option value="student">Siswa</option>
              </select>
            )}
          </>
        }
        bulkActions={
          activeTab !== 'semua' && (
            <>
              {(activeTab === 'siswa' || activeTab === 'master') && (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="text"
                    placeholder="Kelas baru (cth: 8A)"
                    value={bulkClassInput}
                    onChange={(e) => setBulkClassInput(e.target.value)}
                    className="h-8 w-36 rounded-none bg-pixel-panel border-pixel-gray/60 text-sm text-pixel-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={bulkProcessing || !bulkClassInput.trim()}
                    onClick={handleBulkClassUpdate}
                    className="h-8 border-pixel-blue/60 text-pixel-blue hover:bg-pixel-blue/15 font-retro text-base"
                  >
                    Ubah Kelas
                  </Button>
                </div>
              )}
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

      {/* Main Table / Grid Content with Sticky Header & Infinite Scroll */}
      <Card className="border-pixel-gray/30 shadow-pixel-sm overflow-hidden bg-pixel-panel">
        <CardContent className="p-0">
          <StickyTable
            loading={loading}
            loadingText="Memuat data dari database..."
            visibleCount={visibleCount}
            totalCount={totalCount}
            hasMore={hasMore}
            onLoadMore={loadMore}
            onShowAll={showAll}
            sentinelRef={sentinelRef}
          >
            {/* TAB SISWA */}
            {activeTab === 'siswa' && (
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
                    <th className="px-4 py-3.5">Siswa</th>
                    <th className="px-4 py-3.5">Kelas</th>
                    <th className="px-4 py-3.5">Gender</th>
                    <th className="px-4 py-3.5">No. Telepon</th>
                    <th className="px-4 py-3.5">Email Akun</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                        Tidak ada data siswa ditemukan.
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((student) => {
                      const checked = isSelected(student.id)
                      return (
                        <tr
                          key={student.id}
                          className={`transition-colors ${
                            checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/55'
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
                            <InlineEditCell
                              value={student.full_name}
                              ariaLabel={`Edit nama ${student.full_name}`}
                              onSave={(val) => handleInlineStudentUpdate(student.id, 'full_name', val)}
                              displayClassName="font-semibold text-pixel-white text-base"
                            />
                            <div className="font-mono text-xs text-pixel-lavender mt-0.5">
                              NIS: {student.nis}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={student.class}
                              ariaLabel={`Edit kelas ${student.full_name}`}
                              onSave={(val) => handleInlineStudentUpdate(student.id, 'class', val)}
                              renderDisplay={(v) => (
                                <span className="inline-block px-2.5 py-0.5 font-retro text-base bg-pixel-navy border border-pixel-gray/50 text-pixel-peach">
                                  {v || '-'}
                                </span>
                              )}
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={student.gender}
                              type="select"
                              ariaLabel={`Edit gender ${student.full_name}`}
                              options={[
                                { value: 'Laki-laki', label: 'Laki-laki' },
                                { value: 'Perempuan', label: 'Perempuan' },
                              ]}
                              onSave={(val) => handleInlineStudentUpdate(student.id, 'gender', val)}
                              displayClassName="font-retro text-base text-pixel-peach"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={student.phone || ''}
                              placeholder="-"
                              ariaLabel={`Edit telepon ${student.full_name}`}
                              onSave={(val) => handleInlineStudentUpdate(student.id, 'phone', val)}
                              displayClassName="font-mono text-xs text-pixel-lavender"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-pixel-peach font-mono text-xs">
                            {student.users?.[0]?.email || (
                              <span className="text-pixel-lavender/60 italic">Belum ada akun</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                            <Button
                              onClick={() => handleOpenStudentModal(student)}
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit detail ${student.full_name}`}
                              className="h-8 w-8 hover:text-primary"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              onClick={() => handleStudentDelete(student)}
                              variant="ghost"
                              size="icon"
                              aria-label={`Hapus ${student.full_name}`}
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB MASTER */}
            {activeTab === 'master' && (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
                  <tr className="border-b border-pixel-gray/40 font-retro text-base text-pixel-lavender uppercase tracking-wider">
                    <th className="px-4 py-3.5 w-10">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua master siswa"
                        checked={isAllSelected}
                        onChange={toggleAll}
                        className="w-4 h-4 accent-pixel-blue cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3.5">NIS</th>
                    <th className="px-4 py-3.5">Nama</th>
                    <th className="px-4 py-3.5">Kelas</th>
                    <th className="px-4 py-3.5">Gender</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                        Tidak ada data master ditemukan.
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((m) => {
                      const checked = isSelected(m.nis)
                      return (
                        <tr
                          key={m.nis}
                          className={`transition-colors ${
                            checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/55'
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${m.full_name}`}
                              checked={checked}
                              onChange={() => toggleRow(m.nis)}
                              className="w-4 h-4 accent-pixel-blue cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3.5 font-mono text-pixel-lavender">{m.nis}</td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={m.full_name}
                              ariaLabel={`Edit nama ${m.full_name}`}
                              onSave={(val) => handleInlineMasterUpdate(m.nis, 'full_name', val)}
                              displayClassName="font-semibold text-pixel-white text-base"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={m.class}
                              ariaLabel={`Edit kelas ${m.full_name}`}
                              onSave={(val) => handleInlineMasterUpdate(m.nis, 'class', val)}
                              renderDisplay={(v) => (
                                <span className="inline-block px-2.5 py-0.5 font-retro text-base bg-pixel-navy border border-pixel-gray/50 text-pixel-peach">
                                  {v || '-'}
                                </span>
                              )}
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={m.gender}
                              type="select"
                              ariaLabel={`Edit gender ${m.full_name}`}
                              options={[
                                { value: 'Laki-laki', label: 'Laki-laki' },
                                { value: 'Perempuan', label: 'Perempuan' },
                              ]}
                              onSave={(val) => handleInlineMasterUpdate(m.nis, 'gender', val)}
                              displayClassName="font-retro text-base text-pixel-peach"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                            <Button
                              onClick={() => handleOpenMasterModal(m)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-primary"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              onClick={() => handleMasterDelete(m)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB PELATIH */}
            {activeTab === 'pelatih' && (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
                  <tr className="border-b border-pixel-gray/40 font-retro text-base text-pixel-lavender uppercase tracking-wider">
                    <th className="px-4 py-3.5 w-10">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua pelatih"
                        checked={isAllSelected}
                        onChange={toggleAll}
                        className="w-4 h-4 accent-pixel-blue cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3.5">Nama Pelatih</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Terdaftar Pada</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                        Tidak ada data pelatih ditemukan.
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((coach) => {
                      const checked = isSelected(coach.id)
                      return (
                        <tr
                          key={coach.id}
                          className={`transition-colors ${
                            checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/55'
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${coach.full_name}`}
                              checked={checked}
                              onChange={() => toggleRow(coach.id)}
                              className="w-4 h-4 accent-pixel-blue cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={coach.full_name}
                              ariaLabel={`Edit nama pelatih ${coach.full_name}`}
                              onSave={(val) => handleInlineUserUpdate(coach.id, val)}
                              displayClassName="font-semibold text-pixel-white text-base"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-pixel-lavender font-mono text-xs">{coach.email}</td>
                          <td className="px-4 py-3.5 text-pixel-lavender">
                            {new Date(coach.created_at).toLocaleDateString('id-ID')}
                          </td>
                          <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                            <Button
                              onClick={() => handleOpenUserModal(coach, true)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-primary"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              onClick={() => handleUserDelete(coach.id, coach.email)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB WALI MURID */}
            {activeTab === 'parent' && (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
                  <tr className="border-b border-pixel-gray/40 font-retro text-base text-pixel-lavender uppercase tracking-wider">
                    <th className="px-4 py-3.5 w-10">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua wali murid"
                        checked={isAllSelected}
                        onChange={toggleAll}
                        className="w-4 h-4 accent-pixel-blue cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3.5">Nama Wali Murid</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Siswa (Anak)</th>
                    <th className="px-4 py-3.5">Kelas Anak</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                        Tidak ada data wali murid ditemukan.
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((parent) => {
                      const checked = isSelected(parent.id)
                      return (
                        <tr
                          key={parent.id}
                          className={`transition-colors ${
                            checked ? 'bg-pixel-blue/10 hover:bg-pixel-blue/15' : 'hover:bg-pixel-navy/55'
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${parent.full_name}`}
                              checked={checked}
                              onChange={() => toggleRow(parent.id)}
                              className="w-4 h-4 accent-pixel-blue cursor-pointer"
                            />
                          </td>
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={parent.full_name}
                              ariaLabel={`Edit nama wali murid ${parent.full_name}`}
                              onSave={(val) => handleInlineUserUpdate(parent.id, val)}
                              displayClassName="font-semibold text-pixel-white text-base"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-pixel-lavender font-mono text-xs">{parent.email}</td>
                          <td className="px-4 py-3.5 font-semibold text-pixel-white">
                            {parent.students?.full_name || '-'}
                          </td>
                          <td className="px-4 py-3.5">
                            {parent.students?.class ? (
                              <span className="px-2.5 py-0.5 font-retro text-base bg-pixel-blue/15 border border-pixel-blue/40 text-pixel-blue">
                                {parent.students.class}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                            <Button
                              onClick={() => handleOpenUserModal(parent, true)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-primary"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              onClick={() => handleUserDelete(parent.id, parent.email)}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB SEMUA AKUN */}
            {activeTab === 'semua' && (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-pixel-navy shadow-[0_2px_0_0_rgba(0,0,0,0.45)]">
                  <tr className="border-b border-pixel-gray/40 font-retro text-base text-pixel-lavender uppercase tracking-wider">
                    <th className="px-4 py-3.5">Nama Pengguna</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Peran (Role)</th>
                    <th className="px-4 py-3.5">Akun Terdaftar</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pixel-gray/25 text-sm text-pixel-peach">
                  {visibleItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-pixel-lavender font-retro text-lg">
                        Tidak ada data akun ditemukan.
                      </td>
                    </tr>
                  ) : (
                    visibleItems.map((u) => {
                      let roleColor = 'bg-pixel-navy border-pixel-gray/50 text-pixel-peach'
                      if (u.role === 'admin') roleColor = 'bg-pixel-red/15 border-pixel-red/50 text-pixel-red'
                      if (u.role === 'coach') roleColor = 'bg-pixel-blue/15 border-pixel-blue/50 text-pixel-blue'
                      if (u.role === 'parent') roleColor = 'bg-pixel-orange/15 border-pixel-orange/50 text-pixel-orange'
                      if (u.role === 'student') roleColor = 'bg-pixel-green/15 border-pixel-green/50 text-pixel-green'

                      return (
                        <tr key={u.id} className="hover:bg-pixel-navy/55 transition-colors">
                          <td className="px-4 py-3.5">
                            <InlineEditCell
                              value={u.full_name}
                              disabled={u.email === 'admin@sekolah.com'}
                              ariaLabel={`Edit nama ${u.full_name}`}
                              onSave={(val) => handleInlineUserUpdate(u.id, val)}
                              displayClassName="font-semibold text-pixel-white text-base"
                            />
                          </td>
                          <td className="px-4 py-3.5 text-pixel-lavender font-mono text-xs">{u.email}</td>
                          <td className="px-4 py-3.5">
                            <span className={`px-2.5 py-0.5 font-retro text-base border capitalize ${roleColor}`}>
                              {u.role}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-pixel-lavender">
                            {new Date(u.created_at).toLocaleDateString('id-ID')}
                          </td>
                          <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                            <Button
                              onClick={() => handleOpenUserModal(u, true)}
                              disabled={u.email === 'admin@sekolah.com'}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 hover:text-primary disabled:opacity-30"
                            >
                              <Edit2 className="w-4 h-4" />
                            </Button>
                            <Button
                              onClick={() => handleUserDelete(u.id, u.email)}
                              disabled={u.email === 'admin@sekolah.com'}
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-pixel-red hover:bg-pixel-red/15 hover:text-pixel-red disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            )}
          </StickyTable>
        </CardContent>
      </Card>

 {/* --- MODAL TAMBAH/EDIT SISWA --- */}
 {isStudentModalOpen && (
 <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
 <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
 <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
 <h3 className="font-bold text-pixel-white text-lg">
 {selectedStudent ? 'Ubah Data Siswa' : 'Tambah Siswa Baru'}
 </h3>
 <Button onClick={() => { setIsStudentModalOpen(false); setStudentModalError('') }} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
 <X className="w-4 h-4" />
 </Button>
 </div>
 {studentModalError && (
 <div className="mx-6 mt-4 p-3 bg-red-500/15 border border-red-500/50 rounded text-red-400 text-sm flex items-start gap-2">
 <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
 <span>{studentModalError}</span>
 </div>
 )}
 <form onSubmit={handleStudentSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
 <div className="space-y-1.5">
 <Label htmlFor="nis">Nomor Induk Siswa (NIS)</Label>
 <Input
 id="nis"
 required
 disabled={!!selectedStudent}
 placeholder="Contoh: 202601001"
 value={studentForm.nis}
 onChange={e => setStudentForm({...studentForm, nis: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="full_name">Nama Lengkap</Label>
 <Input
 id="full_name"
 required
 placeholder="Contoh: Budi Santoso"
 value={studentForm.full_name}
 onChange={e => setStudentForm({...studentForm, full_name: e.target.value})}
 />
 </div>
 <div className="grid grid-cols-2 gap-4">
 <div className="space-y-1.5">
 <Label htmlFor="class">Kelas</Label>
 <Input
 id="class"
 required
 placeholder="Contoh: VII-A"
 value={studentForm.class}
 onChange={e => setStudentForm({...studentForm, class: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="gender">Gender</Label>
 <select
 id="gender"
 className="flex h-10 w-full rounded-none border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 value={studentForm.gender}
 onChange={e => setStudentForm({...studentForm, gender: e.target.value})}
 >
 <option value="Laki-laki">Laki-laki</option>
 <option value="Perempuan">Perempuan</option>
 </select>
 </div>
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="phone">No. Telepon / HP</Label>
 <Input
 id="phone"
 placeholder="Contoh: 08123456789"
 value={studentForm.phone}
 onChange={e => setStudentForm({...studentForm, phone: e.target.value})}
 />
 </div>
 <div className="border-t border-pixel-gray/30 pt-3 mt-3">
 <p className="font-retro text-base text-pixel-lavender uppercase tracking-wider mb-2">Akun Login Siswa (Opsional)</p>
 <div className="space-y-3">
 <div className="space-y-1.5">
 <Label htmlFor="s_email">Email Akun</Label>
 <Input
 id="s_email"
 type="email"
 placeholder="Contoh: siswa@jhs.com"
 value={studentForm.email}
 onChange={e => setStudentForm({...studentForm, email: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="s_pass">{selectedStudent?.users?.[0] ? 'Ubah Password (Kosongkan jika tidak diubah)' : 'Password Awal'}</Label>
 <Input
 id="s_pass"
 type="password"
 placeholder={selectedStudent?.users?.[0] ? 'Masukkan password baru' : 'Min. 6 karakter'}
 value={studentForm.password}
 onChange={e => setStudentForm({...studentForm, password: e.target.value})}
 />
 </div>
 </div>
 </div>
 <div className="pt-4 border-t border-pixel-gray/30 flex justify-end gap-2 sticky bottom-0 bg-pixel-panel py-3 z-10 shadow-pixel-sm">
 <Button type="button" onClick={() => { setIsStudentModalOpen(false); setStudentModalError('') }} variant="outline" disabled={studentSubmitLoading}>Batal</Button>
 <Button type="submit" disabled={studentSubmitLoading}>
 {studentSubmitLoading ? 'Menyimpan...' : 'Simpan'}
 </Button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* --- MODAL TAMBAH/EDIT AKUN (COACH/PARENT/STUDENT) --- */}
 {isUserModalOpen && (
 <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
 <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
 <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
 <h3 className="font-bold text-pixel-white text-lg">
 {selectedUser ? 'Ubah' : 'Daftar'} Akun {userForm.role === 'coach' ? 'Pelatih' : userForm.role === 'parent' ? 'Wali Murid' : 'Siswa'} {selectedUser ? '' : 'Baru'}
 </h3>
 <Button onClick={() => { setIsUserModalOpen(false); setUserModalError('') }} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
 <X className="w-4 h-4" />
 </Button>
 </div>
 {userModalError && (
 <div className="mx-6 mt-4 p-3 bg-red-500/15 border border-red-500/50 rounded text-red-400 text-sm flex items-start gap-2">
 <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
 <span>{userModalError}</span>
 </div>
 )}
 <form onSubmit={handleUserSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
 <div className="space-y-1.5">
 <Label htmlFor="u_name">Nama Lengkap</Label>
 <Input
 id="u_name"
 required
 placeholder="Nama Lengkap"
 value={userForm.full_name}
 onChange={e => setUserForm({...userForm, full_name: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="u_email">Email Login</Label>
 <Input
 id="u_email"
 type="email"
 required
 disabled={!!selectedUser}
 placeholder={userForm.role === 'student' ?"Contoh: siswa@sekolah.com" :"Contoh: email@sekolah.com"}
 value={userForm.email}
 onChange={e => setUserForm({...userForm, email: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="u_pass">{selectedUser ? 'Ubah Password (Kosongkan jika tidak diubah)' : 'Password Awal (Min. 6 Karakter)'}</Label>
 <Input
 id="u_pass"
 type="password"
 required={!selectedUser}
 placeholder={selectedUser ? 'Masukkan password baru' : 'Password akun'}
 value={userForm.password}
 onChange={e => setUserForm({...userForm, password: e.target.value})}
 />
 </div>
 
 {/* Dropdown Siswa jika mendaftarkan Wali Murid atau Siswa */}
 {(userForm.role === 'parent' || userForm.role === 'student') && (
 <div className="space-y-1.5">
 <Label htmlFor="u_student">Hubungkan ke Profil Siswa</Label>
 <select
 id="u_student"
 required
 className="flex h-10 w-full rounded-none border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 value={userForm.student_id}
 onChange={e => setUserForm({...userForm, student_id: e.target.value})}
 >
 <option value="">-- Pilih Siswa --</option>
 {students.map(st => (
 <option key={st.id} value={st.id}>{st.full_name} ({st.class})</option>
 ))}
 </select>
 </div>
 )}

 <div className="pt-4 border-t border-pixel-gray/30 flex justify-end gap-2 sticky bottom-0 bg-pixel-panel py-3 z-10 shadow-pixel-sm">
 <Button type="button" onClick={() => { setIsUserModalOpen(false); setUserModalError('') }} variant="outline" disabled={userSubmitLoading}>Batal</Button>
 <Button type="submit" disabled={userSubmitLoading}>
 {userSubmitLoading ? 'Menyimpan...' : (selectedUser ? 'Simpan' : 'Daftarkan Akun')}
 </Button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* --- MODAL DATA MASTER SISWA --- */}
 {isMasterModalOpen && (
 <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
 <div className="bg-pixel-panel rounded-none shadow-pixel-lg border border-pixel-gray/30 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
 <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/30 bg-pixel-navy shrink-0">
 <h3 className="font-bold text-pixel-white text-lg">
 {selectedMaster ? 'Ubah Data Acuan Siswa' : 'Tambah Data Acuan Siswa Baru'}
 </h3>
 <Button onClick={() => setIsMasterModalOpen(false)} variant="ghost" size="icon" className="h-8 w-8 rounded-none">
 <X className="w-4 h-4" />
 </Button>
 </div>
 <form onSubmit={handleMasterSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
 <div className="space-y-1.5">
 <Label htmlFor="m_nis">NIS</Label>
 <Input
 id="m_nis"
 required
 disabled={!!selectedMaster}
 placeholder="Contoh: 10001"
 value={masterForm.nis}
 onChange={e => setMasterForm({...masterForm, nis: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="m_name">Nama Lengkap</Label>
 <Input
 id="m_name"
 required
 placeholder="Nama Lengkap"
 value={masterForm.full_name}
 onChange={e => setMasterForm({...masterForm, full_name: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="m_class">Kelas</Label>
 <Input
 id="m_class"
 required
 placeholder="Contoh: VII-A"
 value={masterForm.class}
 onChange={e => setMasterForm({...masterForm, class: e.target.value})}
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="m_gender">Gender</Label>
 <select
 id="m_gender"
 className="flex h-10 w-full rounded-none border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 value={masterForm.gender}
 onChange={e => setMasterForm({...masterForm, gender: e.target.value})}
 >
 <option value="Laki-laki">Laki-laki</option>
 <option value="Perempuan">Perempuan</option>
 </select>
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="m_phone">No. Telepon (Opsional)</Label>
 <Input
 id="m_phone"
 placeholder="Contoh: 081234567890"
 value={masterForm.phone}
 onChange={e => setMasterForm({...masterForm, phone: e.target.value})}
 />
 </div>

 <div className="pt-4 border-t border-pixel-gray/30 flex justify-end gap-2 sticky bottom-0 bg-pixel-panel py-3 z-10 shadow-pixel-sm">
 <Button type="button" onClick={() => setIsMasterModalOpen(false)} variant="outline">Batal</Button>
 <Button type="submit">{selectedMaster ? 'Simpan' : 'Tambah'}</Button>
 </div>
 </form>
 </div>
 </div>
 )}

 {/* --- MODAL IMPORT CSV --- */}
 <ImportCSVModal
 isOpen={isImportModalOpen}
 onClose={() => setIsImportModalOpen(false)}
 type={activeTab === 'siswa' ? 'students' : activeTab === 'master' ? 'student_master' : 'students'}
 onSuccess={() => { fetchData(); setSuccessMsg('Import selesai! Tabel data telah diperbarui.') }}
 />

 {/* --- MODAL STANDARISASI & EKSPOR AKUN SISWA --- */}
 {isStandardizeModalOpen && (
   <div role="dialog" aria-modal="true" data-modal="true" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
     <div className="bg-pixel-panel rounded-none shadow-pixel-lg border-2 border-pixel-yellow w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden pixel-slide-in">
       <div className="flex justify-between items-center px-6 py-4 border-b border-pixel-gray/40 bg-pixel-navy shrink-0">
         <div className="flex items-center gap-2">
           <KeyRound className="w-5 h-5 text-pixel-yellow" />
           <h3 className="font-pixel text-xs text-pixel-white tracking-wide">
             Standarisasi & Ekspor Akun Siswa
           </h3>
         </div>
         <Button onClick={() => setIsStandardizeModalOpen(false)} variant="ghost" size="icon" className="h-8 w-8 rounded-none text-pixel-lavender hover:text-white">
           <X className="w-4 h-4" />
         </Button>
       </div>

       <div className="p-6 space-y-5 overflow-y-auto flex-1">
         <div className="bg-pixel-navy/80 border border-pixel-gray/40 p-4 space-y-2 text-xs font-retro text-pixel-peach">
           <p className="font-semibold text-pixel-white text-sm">
             💡 Format Standarisasi Akun Login:
           </p>
           <ul className="list-disc list-inside space-y-1 text-pixel-lavender">
             <li><strong className="text-pixel-white">Email:</strong> [NIS]@siswa.globalmadani.sch.id</li>
             <li><strong className="text-pixel-white">Password Default:</strong> gm123456</li>
             <li>Siswa yang sudah memiliki akun akan direset passwordnya menjadi default ini.</li>
             <li>Siswa yang belum punya akun akan otomatis dibuatkan akun baru.</li>
           </ul>
         </div>

         <div className="space-y-2">
           <Label htmlFor="export_class" className="font-pixel text-[9px] uppercase tracking-wider text-pixel-lavender">
             Pilih Target Kelas untuk File Excel
           </Label>
           <select
             id="export_class"
             className="flex h-10 w-full rounded-none border border-pixel-gray bg-pixel-navy px-3 py-2 text-sm text-pixel-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-pixel-yellow font-retro"
             value={selectedClassExport}
             onChange={(e) => setSelectedClassExport(e.target.value)}
           >
             <option value="all">📂 Semua Kelas (Workbook dengan Sheet per Kelas)</option>
             {uniqueStudentClasses.map((cls) => (
               <option key={cls} value={cls}>
                 📄 Khusus Kelas {cls}
               </option>
             ))}
           </select>
           <p className="text-[11px] text-pixel-lavender">
             Wali kelas masing-masing dapat langsung menerima sheet/file sesuai kelasnya.
           </p>
         </div>

         {standardizeError && (
           <div className="p-3 bg-pixel-red/20 border border-pixel-red text-pixel-red text-xs">
             <span className="font-bold">Gagal: </span> {standardizeError}
           </div>
         )}

         {standardizeResult && (
           <div className="p-3 bg-pixel-green/20 border border-pixel-green text-pixel-green text-xs space-y-1">
             <div className="font-bold">✓ Berhasil Diproses!</div>
             <div>Total: {standardizeResult.length} akun telah diselaraskan dan file Excel telah diunduh.</div>
           </div>
         )}

         <div className="pt-4 border-t border-pixel-gray/30 flex flex-col sm:flex-row justify-end gap-2 sticky bottom-0 bg-pixel-panel py-3 z-10 shadow-pixel-sm">
           <Button
             type="button"
             variant="outline"
             onClick={handleDirectExportExcel}
             disabled={standardizeLoading}
             className="gap-2 text-pixel-white border-pixel-gray"
           >
             <Download className="w-4 h-4 text-pixel-peach" /> Hanya Unduh Excel
           </Button>
           <Button
             type="button"
             onClick={handleRunStandardization}
             disabled={standardizeLoading}
             className="gap-2 bg-pixel-yellow text-pixel-navy hover:bg-pixel-yellow/90 font-bold"
           >
             {standardizeLoading ? (
               <>
                 <div className="w-4 h-4 border-2 border-pixel-navy border-t-transparent rounded-full animate-spin" />
                 Memproses Akun...
               </>
             ) : (
               <>
                 <KeyRound className="w-4 h-4" /> Reset Akun & Unduh Excel
               </>
             )}
           </Button>
         </div>
       </div>
     </div>
   </div>
 )}
 </div>
 )
}
