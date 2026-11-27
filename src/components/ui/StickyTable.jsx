import { Loader2, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * StickyTable:
 * - Sticky header container (vertical + horizontal scroll with sticky <thead>)
 * - Mobile swipe hint
 * - Infinite scroll sentinel footer + manual "Muat lebih banyak" / "Tampilkan Semua" fallback
 */
export function StickyTable({
  children,
  loading = false,
  loadingText = 'Memuat data...',
  maxHeightClass = 'max-h-[calc(100vh-300px)] min-h-[320px]',
  // Infinite scroll props (optional)
  visibleCount,
  totalCount,
  hasMore = false,
  onLoadMore,
  onShowAll,
  sentinelRef,
}) {
  if (loading) {
    return (
      <div className="p-10 text-center text-pixel-lavender flex flex-col items-center gap-2" aria-busy="true">
        <Loader2 className="w-6 h-6 animate-spin text-pixel-blue" />
        <span className="font-retro text-lg">{loadingText}</span>
      </div>
    )
  }

  return (
    <div>
      {/* Mobile scroll hint */}
      <div className="sm:hidden flex items-center justify-center gap-2 px-3 py-1.5 bg-pixel-navy/80 border-b border-pixel-gray/30 text-pixel-lavender">
        <span className="font-pixel text-[7px] text-pixel-yellow animate-pixel-blink">◀</span>
        <span className="font-retro text-sm tracking-wider">GESER TABEL</span>
        <span className="font-pixel text-[7px] text-pixel-yellow animate-pixel-blink">▶</span>
      </div>

      {/* Scrollable container for Sticky Header */}
      <div className={`overflow-auto relative ${maxHeightClass}`}>
        {children}

        {/* Infinite Scroll Sentinel */}
        {hasMore && (
          <div
            ref={sentinelRef}
            className="flex flex-wrap items-center justify-center gap-3 px-4 py-3 bg-pixel-navy/70 border-t border-pixel-gray/30 text-pixel-lavender"
          >
            <span className="font-retro text-base">
              Menampilkan <strong className="text-pixel-white">{visibleCount}</strong> dari{' '}
              <strong className="text-pixel-white">{totalCount}</strong> data
            </span>
            {onLoadMore && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onLoadMore}
                className="h-7 px-3 font-retro text-sm gap-1 border-pixel-blue/50 text-pixel-blue hover:bg-pixel-blue/10"
              >
                <ChevronDown className="w-3.5 h-3.5" />
                Muat Lagi
              </Button>
            )}
            {onShowAll && (
              <button
                type="button"
                onClick={onShowAll}
                className="font-retro text-sm text-pixel-yellow hover:underline underline-offset-2"
              >
                Tampilkan Semua ({totalCount})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footer summary when all loaded */}
      {!hasMore && typeof totalCount === 'number' && totalCount > 0 && (
        <div className="px-4 py-2 bg-pixel-navy/50 border-t border-pixel-gray/30 flex items-center justify-between text-xs font-retro text-pixel-lavender">
          <span>Menampilkan semua {totalCount} data</span>
          <span className="hidden sm:inline text-pixel-lavender/70">Klik sel yang memiliki ikon pensil untuk edit langsung</span>
        </div>
      )}
    </div>
  )
}

