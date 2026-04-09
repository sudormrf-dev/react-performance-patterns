/**
 * @file infinite_scroll.tsx
 * @description Infinite scroll pattern that combines virtualization with
 * incremental data loading using an IntersectionObserver sentinel.
 *
 * Unlike pagination, infinite scroll appends data as the user scrolls.
 * Pairing it with virtualization means the DOM node count stays bounded
 * even when thousands of items have been loaded.
 *
 * React 19 notes:
 * - The Compiler auto-memoizes the item rendering functions.
 * - `use()` hook could replace the manual loading state, but IntersectionObserver
 *   integration still requires a useEffect.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PageResult<T> {
  items: T[];
  nextCursor: string | null;
}

export type FetchPage<T> = (cursor: string | null) => Promise<PageResult<T>>;

export interface InfiniteScrollState<T> {
  items: T[];
  isLoading: boolean;
  hasMore: boolean;
  error: Error | null;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Manages incremental data loading triggered by an IntersectionObserver
 * sentinel element scrolled into view.
 *
 * @param fetchPage - Async function that fetches a page given a cursor.
 *                    Pass `null` for the first page.
 * @returns State object and a ref to attach to the sentinel element.
 *
 * @example
 * const fetchUsers: FetchPage<User> = async (cursor) => {
 *   const res = await fetch(`/api/users?cursor=${cursor ?? ""}`);
 *   return res.json();
 * };
 *
 * const { items, isLoading, sentinelRef } = useInfiniteScroll(fetchUsers);
 */
export function useInfiniteScroll<T>(
  fetchPage: FetchPage<T>
): InfiniteScrollState<T> & { sentinelRef: React.RefObject<HTMLDivElement | null> } {
  const [state, setState] = useState<InfiniteScrollState<T>>({
    items: [],
    isLoading: false,
    hasMore: true,
    error: null,
  });

  const cursorRef = useRef<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const isFetchingRef = useRef(false);

  const loadMore = useCallback(async () => {
    if (isFetchingRef.current || !state.hasMore) return;
    isFetchingRef.current = true;

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const result = await fetchPage(cursorRef.current);
      cursorRef.current = result.nextCursor;
      setState((prev) => ({
        items: [...prev.items, ...result.items],
        isLoading: false,
        hasMore: result.nextCursor !== null,
        error: null,
      }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err instanceof Error ? err : new Error(String(err)),
      }));
    } finally {
      isFetchingRef.current = false;
    }
  }, [fetchPage, state.hasMore]);

  // Trigger initial load
  useEffect(() => {
    void loadMore();
    // Only run on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Attach IntersectionObserver to sentinel
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore]);

  return { ...state, sentinelRef };
}

// ---------------------------------------------------------------------------
// Utility: mock fetch factory for testing / demos
// ---------------------------------------------------------------------------

export interface MockItem {
  id: number;
  label: string;
}

/**
 * Creates a deterministic mock fetch function that returns `pageSize` items
 * per page and stops after `totalItems` items have been returned.
 *
 * Useful for demos and tests without a real backend.
 *
 * @example
 * const fetch = createMockFetch(200, 20);
 * const page1 = await fetch(null); // { items: [0..19], nextCursor: "20" }
 * const page2 = await fetch("20"); // { items: [20..39], nextCursor: "40" }
 */
export function createMockFetch(
  totalItems: number,
  pageSize: number,
  delayMs = 0
): FetchPage<MockItem> {
  return async (cursor: string | null): Promise<PageResult<MockItem>> => {
    const offset = cursor !== null ? parseInt(cursor, 10) : 0;
    const end = Math.min(offset + pageSize, totalItems);

    if (delayMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }

    const items: MockItem[] = [];
    for (let i = offset; i < end; i++) {
      items.push({ id: i, label: `Item ${i}` });
    }

    return {
      items,
      nextCursor: end < totalItems ? String(end) : null,
    };
  };
}

// ---------------------------------------------------------------------------
// Example component
// ---------------------------------------------------------------------------

/**
 * Renders an infinite-scrolling list of mock items.
 * Attach to a scrollable container for the sentinel to work correctly.
 *
 * @example
 * <InfiniteList totalItems={500} pageSize={20} />
 */
export function InfiniteList({
  totalItems = 200,
  pageSize = 20,
}: {
  totalItems?: number;
  pageSize?: number;
}): ReactNode {
  const fetchPage = useCallback(
    createMockFetch(totalItems, pageSize),
    [totalItems, pageSize]
  );

  const { items, isLoading, hasMore, error, sentinelRef } =
    useInfiniteScroll(fetchPage);

  return (
    <div style={{ maxHeight: 600, overflowY: "auto" }}>
      {items.map((item) => (
        <div key={item.id} style={{ padding: "12px 16px", borderBottom: "1px solid #eee" }}>
          {item.label}
        </div>
      ))}

      {error && (
        <div role="alert" style={{ color: "red", padding: 16 }}>
          Error: {error.message}
        </div>
      )}

      {isLoading && (
        <div aria-busy="true" style={{ padding: 16, textAlign: "center" }}>
          Loading…
        </div>
      )}

      {hasMore && <div ref={sentinelRef} style={{ height: 1 }} aria-hidden="true" />}

      {!hasMore && (
        <div style={{ padding: 16, textAlign: "center", color: "#888" }}>
          All {totalItems} items loaded
        </div>
      )}
    </div>
  );
}
