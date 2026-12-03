import { useState, useEffect, useMemo } from 'react'
import { X, Sparkles, Loader2, CheckSquare, Square, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '../../lib/supabaseClient'
import { toast } from '@/stores/toastStore'
import { soundManager } from '@/utils/soundEffects'
import { convertGradeScale1To10, calculateAvgScore, getPredikat } from '../../utils/gradeUtils'

export default function BulkScaleConvertModal({ isOpen, onClose, rows, onConverted }) {
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [converting, setConverting] = useState(false)

  const previewRows = useMemo(() => {
    return (rows || []).map((row) => {
      const converted = convertGradeScale1To10({
        attitude_score: row.attitude_score,
        skill_score: row.skill_score,
        activity_score: row.activity_score,
      })
      const newAvg = calculateAvgScore(
        converted.attitude_score,
        converted.skill_score,
        converted.activity_score
      )
      return {
        ...row,
        newAttitude: converted.attitude_score,
        newSkill: converted.skill_score,
        newActivity: converted.activity_score,
        newAvg,
        newPredikat: getPredikat(newAvg),
      }
    })
  }, [rows])

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set((rows || []).map((r) => r.id)))
    }
  }, [isOpen, rows])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !converting) onClose()
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
    }
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, converting, onClose])

  if (!isOpen) return null

  const toggleId = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selectedIds.size === previewRows.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(previewRows.map((r) => r.id)))
    }
  }

  const handleConfirm = async () => {
    const targets = previewRows.filter((r) => selectedIds.has(r.id))
    if (targets.length === 0 || converting) return

    setConverting(true)
    const nowIso = new Date().toISOString()
    const updatedMap = new Map()
    let failCount = 0

    try {
      const chunkSize = 10
      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize)
        const results = await Promise.all(
          chunk.map(async (item) => {
            const payload = {
              attitude_score: item.newAttitude,
              skill_score: item.newSkill,
              activity_score: item.newActivity,
              graded_at: nowIso,
            }
            const { error } = await supabase
              .from('grades')
              .update(payload)
              .eq('id', item.id)
            if (error) {
              console.error(`Failed converting grade ${item.id}:`, error)
              return { ok: false, id: item.id }
            }
            return { ok: true, id: item.id, payload }
          })
        )

        results.forEach((res) => {
          if (res.ok) updatedMap.set(res.id, res.payload)
          else failCount++
        })
      }

      if (updatedMap.size > 0) {
        onConverted?.(updatedMap)
      }

      if (failCount === 0) {
        soundManager.playSuccess?.()
        toast.success(
          `Berhasil mengonversi ${updatedMap.size} nilai dari skala 1–10 ke 10–100.`,
          'Konversi Selesai'
        )
        onClose()
      } else {
        soundManager.playError?.()
        toast.error(
          `${updatedMap.size} nilai berhasil dikonversi, ${failCount} gagal diperbarui.`
        )
      }
    } catch (err) {
      console.error('Bulk convert error:', err)
      soundManager.playError?.()
      toast.error('Gagal mengonversi nilai: ' + (err.message || 'Terjadi kesalahan'))
    } finally {
      setConverting(false)
    }
  }

  const formatScore = (val) => (val !== null && val !== undefined ? val : '-')

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-convert-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !converting) onClose()
      }}
    >
      <div className="w-full max-w-4xl bg-pixel-panel border-2 border-amber-400/60 shadow-pixel-lg overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-pixel-navy border-b-2 border-pixel-gray/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/20 border border-amber-400/50 text-amber-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 id="bulk-convert-modal-title" className="font-pixel text-sm text-pixel-white uppercase tracking-wider">
                Konversi Massal Skala 1–10 → 10–100 (×10)
              </h3>
              <p className="text-xs text-pixel-lavender mt-0.5">
                Hanya nilai pada rentang 1–10 yang akan dikalikan 10. Nilai ≥ 11 atau 0 tetap dipertahankan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={converting}
            aria-label="Tutup modal"
            className="p-1.5 text-pixel-lavender hover:text-pixel-white hover:bg-pixel-gray/20 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="px-5 py-3 bg-amber-500/10 border-b border-amber-400/30 flex items-center justify-between gap-3 text-xs text-amber-200 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Periksa pratinjau di bawah sebelum menyimpan. Semua perubahan otomatis tercatat di <span className="font-bold">Log Audit Nilai</span>.
            </span>
          </div>
          <span className="font-mono font-bold whitespace-nowrap">
            {selectedIds.size} / {previewRows.length} dipilih
          </span>
        </div>

        {/* Preview Table */}
        <div className="overflow-auto flex-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-pixel-navy border-b border-pixel-gray/40 text-pixel-lavender">
              <tr>
                <th className="p-3 pl-5 w-10">
                  <button
                    type="button"
                    onClick={toggleAll}
                    disabled={converting}
                    className="text-pixel-peach hover:text-pixel-white"
                    title={selectedIds.size === previewRows.length ? 'Batal pilih semua' : 'Pilih semua'}
                  >
                    {selectedIds.size === previewRows.length && previewRows.length > 0 ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="p-3">Siswa</th>
                <th className="p-3">Ekstrakurikuler</th>
                <th className="p-3 text-center">Sikap</th>
                <th className="p-3 text-center">Keterampilan</th>
                <th className="p-3 text-center">Pengetahuan</th>
                <th className="p-3 pr-5 text-center">Rata-rata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pixel-gray/30">
              {previewRows.map((r) => {
                const checked = selectedIds.has(r.id)
                return (
                  <tr
                    key={r.id}
                    onClick={() => !converting && toggleId(r.id)}
                    className={`cursor-pointer transition-colors ${
                      checked ? 'bg-amber-500/5 hover:bg-amber-500/10' : 'opacity-50 hover:bg-pixel-navy/30'
                    }`}
                  >
                    <td className="p-3 pl-5">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-amber-300" />
                      ) : (
                        <Square className="w-4 h-4 text-pixel-lavender" />
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-pixel-white">{r.studentName}</div>
                      <div className="text-[11px] text-pixel-lavender font-mono">{r.nis} • {r.class}</div>
                    </td>
                    <td className="p-3">
                      <div className="text-pixel-peach font-medium">{r.ekskulName}</div>
                      <div className="text-[11px] text-pixel-lavender">{r.semester} ({r.academicYear})</div>
                    </td>
                    <td className="p-3 text-center font-mono">
                      <span className="text-pixel-lavender line-through mr-1">{formatScore(r.attitude_score)}</span>
                      <span className="text-pixel-green font-bold">→ {formatScore(r.newAttitude)}</span>
                    </td>
                    <td className="p-3 text-center font-mono">
                      <span className="text-pixel-lavender line-through mr-1">{formatScore(r.skill_score)}</span>
                      <span className="text-pixel-green font-bold">→ {formatScore(r.newSkill)}</span>
                    </td>
                    <td className="p-3 text-center font-mono">
                      <span className="text-pixel-lavender line-through mr-1">{formatScore(r.activity_score)}</span>
                      <span className="text-pixel-green font-bold">→ {formatScore(r.newActivity)}</span>
                    </td>
                    <td className="p-3 pr-5 text-center font-mono">
                      <span className="text-pixel-lavender line-through mr-1">{r.avg}</span>
                      <span className="text-pixel-white font-extrabold">→ {r.newAvg} ({r.newPredikat})</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-pixel-navy/70 border-t border-pixel-gray/40 flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={converting}
            className="border-pixel-gray/50 text-pixel-lavender hover:text-pixel-white"
          >
            Batal
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={converting || selectedIds.size === 0}
            className="bg-amber-500 text-pixel-navy hover:bg-amber-400 font-bold gap-1.5"
          >
            {converting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Mengonversi...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Konversi {selectedIds.size} Nilai (×10)
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

