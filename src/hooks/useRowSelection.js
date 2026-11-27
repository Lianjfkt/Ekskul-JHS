import { useState, useCallback, useMemo, useEffect } from 'react'

/**
 * Row selection hook for Multiple Action (Bulk Actions) in tables.
 */
export function useRowSelection(items = [], getId = (item) => item.id, resetDeps = []) {
  const [selectedIds, setSelectedIds] = useState(() => new Set())

  useEffect(() => {
    setSelectedIds(new Set())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetDeps)

  const itemIds = useMemo(() => items.map(getId), [items, getId])

  const toggleRow = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleAll = useCallback(() => {
    setSelectedIds((prev) => {
      const allSelected = itemIds.length > 0 && itemIds.every((id) => prev.has(id))
      if (allSelected) return new Set()
      return new Set(itemIds)
    })
  }, [itemIds])

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set())
  }, [])

  const selectedCount = selectedIds.size
  const isAllSelected = itemIds.length > 0 && itemIds.every((id) => selectedIds.has(id))
  const isIndeterminate = selectedCount > 0 && !isAllSelected

  return {
    selectedIds,
    selectedCount,
    isAllSelected,
    isIndeterminate,
    toggleRow,
    toggleAll,
    clearSelection,
    isSelected: (id) => selectedIds.has(id),
  }
}

