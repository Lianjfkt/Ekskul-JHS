import { useState, useEffect, useRef, useCallback, useMemo } from 'react'

/**
 * Progressive rendering / infinite scroll hook for client-side or pre-fetched lists.
 * Uses IntersectionObserver on a sentinel element to append `pageSize` items automatically.
 */
export function useInfiniteScroll(items = [], { pageSize = 30, resetDeps = [] } = {}) {
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const sentinelRef = useRef(null)

  // Reset visibleCount when filters/tabs/search change
  useEffect(() => {
    setVisibleCount(pageSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageSize, ...resetDeps])

  const totalCount = items.length
  const hasMore = visibleCount < totalCount

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + pageSize, totalCount))
  }, [pageSize, totalCount])

  const showAll = useCallback(() => {
    setVisibleCount(totalCount)
  }, [totalCount])

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore()
        }
      },
      { rootMargin: '120px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, loadMore])

  const visibleItems = useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount]
  )

  return {
    visibleItems,
    visibleCount: Math.min(visibleCount, totalCount),
    totalCount,
    hasMore,
    loadMore,
    showAll,
    sentinelRef,
  }
}

