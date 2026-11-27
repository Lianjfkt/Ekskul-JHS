import { Search, X, Filter, RotateCcw, CheckSquare } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

/**
 * SmartToolbar:
 * 1. Unified search input with clear button
 * 2. Filter dropdowns / controls slot
 * 3. Active filter chips + one-click reset
 * 4. Result count indicator
 * 5. Contextual Multiple Action (Bulk Action) bar when selectedCount > 0
 */
export function SmartToolbar({
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Cari data...',
  filters = null,
  activeFilters = [], // [{ key, label, value, onRemove }]
  onResetFilters,
  totalCount = 0,
  filteredCount = 0,
  selectedCount = 0,
  onClearSelection,
  bulkActions = null,
  rightActions = null,
  className = '',
}) {
  const hasActiveFilters = Boolean(searchQuery) || activeFilters.length > 0

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Contextual Bulk Action Bar (replaces/overlays when rows are selected) */}
      {selectedCount > 0 ? (
        <div
          role="region"
          aria-label="Aksi massal"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-pixel-navy border-2 border-pixel-blue shadow-pixel-sm animate-pixel-pop"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-pixel-blue text-pixel-black font-pixel text-[10px]">
              <CheckSquare className="w-3.5 h-3.5" />
              {selectedCount} DIPILIH
            </span>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-sm font-retro text-pixel-lavender hover:text-pixel-white underline underline-offset-2"
            >
              Batal pilih
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bulkActions}
          </div>
        </div>
      ) : null}

      {/* Main Search + Filter Row */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 p-3 bg-pixel-panel border border-pixel-gray/40 shadow-pixel-sm">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-pixel-lavender w-4 h-4 pointer-events-none" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-9 pr-9 h-10 bg-pixel-navy/70 border-pixel-gray/50 focus-visible:ring-primary rounded-none text-pixel-white placeholder:text-pixel-lavender/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-pixel-lavender hover:text-pixel-white p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Controls */}
        {filters && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-retro text-pixel-lavender uppercase tracking-wider mr-0.5">
              <Filter className="w-3.5 h-3.5 text-pixel-blue" />
              Filter:
            </span>
            {filters}
          </div>
        )}

        {/* Right Actions & Counter */}
        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
          {rightActions}
          <span className="px-2.5 py-1 bg-pixel-navy/80 border border-pixel-gray/40 font-retro text-sm text-pixel-peach whitespace-nowrap">
            {filteredCount === totalCount
              ? `${totalCount} data`
              : `${filteredCount} / ${totalCount} data`}
          </span>
        </div>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap items-center gap-2 px-1">
          <span className="font-retro text-sm text-pixel-lavender">Filter aktif:</span>
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-pixel-panel-light border border-pixel-blue/50 text-pixel-white font-retro text-sm hover:border-pixel-red"
            >
              <span>Cari: &ldquo;{searchQuery}&rdquo;</span>
              <X className="w-3 h-3 text-pixel-lavender" />
            </button>
          )}
          {activeFilters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={f.onRemove}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-pixel-panel-light border border-pixel-blue/50 text-pixel-white font-retro text-sm hover:border-pixel-red"
            >
              <span>{f.label}: {f.value}</span>
              <X className="w-3 h-3 text-pixel-lavender" />
            </button>
          ))}
          {onResetFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-6 px-2 text-xs font-retro text-pixel-yellow hover:text-pixel-white hover:bg-pixel-navy/60 gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Semua
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

