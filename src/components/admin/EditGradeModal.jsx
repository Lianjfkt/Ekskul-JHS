import { useState, useEffect, useMemo } from 'react'
import { X, Save, Loader2, Sparkles, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '../../lib/supabaseClient'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import {
  calculateAvgScore,
  getPredikat,
  isValidGradeScoreInput,
  parseGradeScoreForSave,
  hasScale1To10Score,
  convertGradeScale1To10,
} from '../../utils/gradeUtils'

export default function EditGradeModal({ isOpen, onClose, grade, onSaved }) {
  const [attitude, setAttitude] = useState('')
  const [skill, setSkill] = useState('')
  const [activity, setActivity] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (isOpen && grade) {
      setAttitude(
        grade.attitude_score !== null && grade.attitude_score !== undefined
          ? String(grade.attitude_score)
          : ''
      )
      setSkill(
        grade.skill_score !== null && grade.skill_score !== undefined
          ? String(grade.skill_score)
          : ''
      )
      setActivity(
        grade.activity_score !== null && grade.activity_score !== undefined
          ? String(grade.activity_score)
          : ''
      )
      setNotes(grade.notes || '')
      setErrorMsg('')
    }
  }, [isOpen, grade])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
    }
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, saving, onClose])

  const previewStats = useMemo(() => {
    const att = parseGradeScoreForSave(attitude)
    const sk = parseGradeScoreForSave(skill)
    const act = parseGradeScoreForSave(activity)
    const avg = calculateAvgScore(att, sk, act)
    return { avg, predikat: getPredikat(avg) }
  }, [attitude, skill, activity])

  const canQuickConvert = useMemo(() => {
    return hasScale1To10Score({
      attitude_score: parseGradeScoreForSave(attitude),
      skill_score: parseGradeScoreForSave(skill),
      activity_score: parseGradeScoreForSave(activity),
    })
  }, [attitude, skill, activity])

  if (!isOpen || !grade) return null

  const handleScoreInput = (setter) => (e) => {
    const val = e.target.value
    if (!isValidGradeScoreInput(val)) return
    setter(val)
    setErrorMsg('')
  }

  const handleQuickConvert10x = () => {
    const converted = convertGradeScale1To10({
      attitude_score: parseGradeScoreForSave(attitude),
      skill_score: parseGradeScoreForSave(skill),
      activity_score: parseGradeScoreForSave(activity),
    })
    setAttitude(converted.attitude_score !== null ? String(converted.attitude_score) : '')
    setSkill(converted.skill_score !== null ? String(converted.skill_score) : '')
    setActivity(converted.activity_score !== null ? String(converted.activity_score) : '')
    soundManager.playBlip?.()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return

    if (
      !isValidGradeScoreInput(attitude) ||
      !isValidGradeScoreInput(skill) ||
      !isValidGradeScoreInput(activity)
    ) {
      setErrorMsg('Nilai harus berupa angka bulat antara 0 sampai 100.')
      return
    }

    const attVal = parseGradeScoreForSave(attitude)
    const skVal = parseGradeScoreForSave(skill)
    const actVal = parseGradeScoreForSave(activity)
    const trimmedNotes = notes.trim()

    if (attVal === null && skVal === null && actVal === null && trimmedNotes === '') {
      setErrorMsg('Minimal satu nilai atau catatan harus diisi.')
      return
    }

    setSaving(true)
    setErrorMsg('')
    try {
      const updates = {
        attitude_score: attVal,
        skill_score: skVal,
        activity_score: actVal,
        notes: trimmedNotes,
        graded_at: new Date().toISOString(),
      }

      const { error } = await supabase
        .from('grades')
        .update(updates)
        .eq('id', grade.id)

      if (error) throw error

      soundManager.playSuccess?.()
      toast.success(
        `Nilai ${grade.studentName || 'siswa'} berhasil diperbarui (perubahan tercatat di Log Audit).`,
        'Nilai Diperbarui'
      )
      onSaved?.(grade.id, updates)
      onClose()
    } catch (err) {
      console.error('Error updating grade:', err)
      setErrorMsg('Gagal memperbarui nilai: ' + (err.message || 'Terjadi kesalahan'))
      soundManager.playError?.()
      toast.error('Gagal memperbarui nilai: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-grade-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="w-full max-w-lg bg-pixel-panel border-2 border-pixel-gray/60 shadow-pixel-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-pixel-navy border-b-2 border-pixel-gray/40 flex items-center justify-between">
          <div>
            <h3 id="edit-grade-modal-title" className="font-pixel text-sm text-pixel-white uppercase tracking-wider">
              Edit Nilai Siswa
            </h3>
            <p className="text-xs text-pixel-lavender mt-0.5">
              Perbaikan nilai inputan pelatih (skala 0–100)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup modal"
            className="p-1.5 text-pixel-lavender hover:text-pixel-white hover:bg-pixel-gray/20 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Student & Ekskul Metadata */}
          <div className="p-3 bg-pixel-navy/60 border border-pixel-gray/40 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-pixel-white text-sm">{grade.studentName}</span>
              <span className="font-mono text-pixel-peach">NIS: {grade.nis} • Kelas {grade.class}</span>
            </div>
            <div className="text-pixel-lavender">
              Ekskul: <span className="text-pixel-peach font-medium">{grade.ekskulName}</span> • {grade.semester} ({grade.academicYear})
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 bg-pixel-red/15 border border-pixel-red/50 text-pixel-red text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {canQuickConvert && (
            <div className="p-3 bg-amber-500/10 border border-amber-400/50 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-amber-200">
                Terdeteksi nilai berskala <span className="font-bold">1–10</span>. Konversi otomatis ke skala 10–100?
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleQuickConvert10x}
                className="bg-amber-500/20 border border-amber-400 text-amber-200 hover:bg-amber-500/30 text-xs gap-1.5 h-7"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Kalikan ×10
              </Button>
            </div>
          )}

          {/* Score Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-pixel-lavender">
                Nilai Sikap (0–100)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={attitude}
                onChange={handleScoreInput(setAttitude)}
                placeholder="0-100"
                disabled={saving}
                className="w-full h-10 px-3 bg-pixel-navy border-2 border-pixel-gray/50 focus:border-pixel-blue text-pixel-white font-mono text-sm focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-pixel-lavender">
                Keterampilan (0–100)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={skill}
                onChange={handleScoreInput(setSkill)}
                placeholder="0-100"
                disabled={saving}
                className="w-full h-10 px-3 bg-pixel-navy border-2 border-pixel-gray/50 focus:border-pixel-blue text-pixel-white font-mono text-sm focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-pixel-lavender">
                Pengetahuan (0–100)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={activity}
                onChange={handleScoreInput(setActivity)}
                placeholder="0-100"
                disabled={saving}
                className="w-full h-10 px-3 bg-pixel-navy border-2 border-pixel-gray/50 focus:border-pixel-blue text-pixel-white font-mono text-sm focus:outline-none"
              />
            </div>
          </div>

          {/* Live Average & Predikat Preview */}
          <div className="p-3 bg-pixel-navy/40 border border-pixel-gray/30 flex items-center justify-between text-xs">
            <span className="text-pixel-lavender">Pratinjau Rata-rata & Predikat:</span>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base text-pixel-white">{previewStats.avg}</span>
              <span
                className={`inline-block w-7 h-7 leading-7 text-center font-black text-xs ${
                  previewStats.predikat === 'A'
                    ? 'bg-pixel-green/10 text-pixel-green border border-emerald-200'
                    : previewStats.predikat === 'B'
                    ? 'bg-blue-50 text-pixel-blue border border-blue-200'
                    : previewStats.predikat === 'C'
                    ? 'bg-amber-50 text-pixel-orange border border-amber-200'
                    : 'bg-pixel-red/10 text-pixel-red border border-rose-200'
                }`}
              >
                {previewStats.predikat}
              </span>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-pixel-lavender">
              Catatan Pelatih / Admin
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={saving}
              placeholder="Catatan perkembangan siswa (opsional)..."
              className="w-full p-3 bg-pixel-navy border-2 border-pixel-gray/50 focus:border-pixel-blue text-pixel-white text-sm focus:outline-none resize-y"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-pixel-gray/30">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="border-pixel-gray/50 text-pixel-lavender hover:text-pixel-white"
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="bg-pixel-green text-pixel-navy hover:bg-pixel-green/90 font-bold gap-1.5"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Simpan Perubahan
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

