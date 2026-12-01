import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { enrichGradeStats } from '../utils/gradeUtils'

export function useGrades(studentId, semesterFilter = null) {
  const [grades, setGrades] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchGrades = useCallback(async () => {
    if (!studentId) { setLoading(false); return }
    setLoading(true)
    setError(null)
    try {
      let query = supabase
        .from('grades')
        .select(`
          id, semester, academic_year,
          attitude_score, skill_score, activity_score, notes, graded_at,
          extracurriculars(id, name, schedule, description)
        `)
        .eq('student_id', studentId)
        .order('graded_at', { ascending: false })

      if (semesterFilter) {
        query = query.eq('semester', semesterFilter)
      }

      const { data, error: queryError } = await query
      if (queryError) throw queryError

      const enriched = (data || []).map(g => ({
        ...g,
        ...enrichGradeStats(g)
      }))

      setGrades(enriched)
    } catch (err) {
      console.error('useGrades error:', err)
      setError(err.message || 'Gagal memuat data nilai')
    } finally {
      setLoading(false)
    }
  }, [studentId, semesterFilter])

  useEffect(() => {
    fetchGrades()

    if (!studentId) return

    const channel = supabase
      .channel(`grades-${studentId}-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'grades',
        filter: `student_id=eq.${studentId}`
      }, () => fetchGrades())
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchGrades, studentId])

  return { grades, loading, error, refetch: fetchGrades }
}
