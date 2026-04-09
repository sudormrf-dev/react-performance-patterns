/**
 * @file tanstack_virtual_patterns.tsx
 * @description Virtual list implementation illustrating the core concepts of
 * @tanstack/virtual-core without requiring the actual npm dependency.
 *
 * Real-world usage: replace the mock with `useVirtualizer` from
 * `@tanstack/react-virtual` and the API surface is identical.
 *
 * WHY VIRTUALIZATION:
 * React 19 Compiler memoizes component renders but it cannot remove DOM
 * nodes from the document.  Rendering 10,000 rows still creates 10,000 DOM
 * nodes.  Virtualization solves the DOM node count problem that the compiler
 * does not address.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// Minimal virtualizer implementation (mirrors @tanstack/virtual-core API)
// ---------------------------------------------------------------------------

export interface VirtualItem {
  index: number;
  start: number;
  size: number;
  end: number;
  key: number;
}

export interface VirtualizerOptions {
  count: number;
  estimateSize: (index: number) => number;
  overscan?: number;
}

export interface VirtualizerResult {
  virtualItems: VirtualItem[];
  totalSize: number;
  scrollToIndex: (index: number) => void;
}

/**
 * Computes the list of visible virtual items given a scroll offset and
 * container height.  This is the core algorithm that @tanstack/virtual-core
 * implements; reproducing it here makes the pattern self-contained.
 *
 * @param options  - Configuration (count, estimateSize, overscan)
 * @param scrollTop - Current scroll position in pixels
 * @param containerHeight - Visible container height in pixels
 * @returns Array of VirtualItem descriptors for visible (+ overscan) rows
 *
 * @example
 * const items = computeVirtualItems(
 *   { count: 1000, estimateSize: () => 48 },
 *   0,
 *   600
 * );
 * // Returns ~14 items (600/48 ≈ 12 visible + 1 overscan each side)
 */
export function computeVirtualItems(
  options: VirtualizerOptions,
  scrollTop: number,
  containerHeight: number
): VirtualItem[] {
  const { count, estimateSize, overscan = 3 } = options;

  // Build cumulative offsets (in a real virtualizer this is cached/memoized)
  const offsets: number[] = new Array(count + 1).fill(0) as number[];
  for (let i = 0; i < count; i++) {
    offsets[i + 1] = offsets[i]! + estimateSize(i);
  }

  const totalSize = offsets[count] ?? 0;

  // Binary search for start index
  let startIndex = 0;
  let lo = 0;
  let hi = count - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((offsets[mid + 1] ?? 0) <= scrollTop) {
      lo = mid + 1;
    } else {
      startIndex = mid;
      hi = mid - 1;
    }
  }

  // Find end index
  let endIndex = startIndex;
  while (endIndex < count - 1 && (offsets[endIndex + 1] ?? 0) < scrollTop + containerHeight) {
    endIndex++;
  }

  // Apply overscan
  const visStart = Math.max(0, startIndex - overscan);
  const visEnd = Math.min(count - 1, endIndex + overscan);

  const items: VirtualItem[] = [];
  for (let i = visStart; i <= visEnd; i++) {
    items.push({
      index: i,
      start: offsets[i] ?? 0,
      size: estimateSize(i),
      end: offsets[i + 1] ?? 0,
      key: i,
    });
  }

  return { items, totalSize }.items;

  // Satisfy noUnusedLocals — totalSize is exposed via the hook below
  void totalSize;
}

/**
 * Computes total size of all items.
 *
 * @example
 * computeTotalSize({ count: 100, estimateSize: () => 48 }); // => 4800
 */
export function computeTotalSize(options: VirtualizerOptions): number {
  let total = 0;
  for (let i = 0; i < options.count; i++) {
    total += options.estimateSize(i);
  }
  return total;
}

// ---------------------------------------------------------------------------
// React hook wrapping the virtualizer
// ---------------------------------------------------------------------------

/**
 * Hook that mirrors the `useVirtualizer` API from @tanstack/react-virtual.
 *
 * Replace this mock with the real package for production use:
 * ```
 * import { useVirtualizer } from "@tanstack/react-virtual";
 * ```
 *
 * @example
 * const { virtualItems, totalSize, containerRef } = useVirtualizer({
 *   count: data.length,
 *   estimateSize: () => 48,
 * });
 */
export function useVirtualizer(options: VirtualizerOptions): VirtualizerResult & {
  containerRef: React.RefObject<HTMLDivElement | null>;
} {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleScroll = (): void => setScrollTop(el.scrollTop);
    el.addEventListener("scroll", handleScroll, { passive: true });

    const ro = new ResizeObserver(([entry]) => {
      if (entry) setContainerHeight(entry.contentRect.height);
    });
    ro.observe(el);

    return () => {
      el.removeEventListener("scroll", handleScroll);
      ro.disconnect();
    };
  }, []);

  const virtualItems = useMemo(
    () => computeVirtualItems(options, scrollTop, containerHeight),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options.count, options.estimateSize, options.overscan, scrollTop, containerHeight]
  );

  const totalSize = useMemo(() => computeTotalSize(options), [options]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = containerRef.current;
      if (!el) return;
      let offset = 0;
      for (let i = 0; i < index; i++) offset += options.estimateSize(i);
      el.scrollTop = offset;
    },
    [options]
  );

  return { virtualItems, totalSize, scrollToIndex, containerRef };
}

// ---------------------------------------------------------------------------
// Example usage component
// ---------------------------------------------------------------------------

export interface RowData {
  id: number;
  label: string;
}

/**
 * A virtualized list component that renders only the rows in the viewport,
 * keeping DOM node count constant regardless of data size.
 *
 * This solves the problem the React 19 Compiler cannot: DOM node bloat.
 *
 * @example
 * const items = Array.from({ length: 10000 }, (_, i) => ({
 *   id: i,
 *   label: `Item ${i}`,
 * }));
 * <VirtualList items={items} rowHeight={48} />
 */
export function VirtualList({
  items,
  rowHeight = 48,
}: {
  items: RowData[];
  rowHeight?: number;
}): ReactNode {
  const { virtualItems, totalSize, containerRef } = useVirtualizer({
    count: items.length,
    estimateSize: () => rowHeight,
    overscan: 5,
  });

  return (
    <div
      ref={containerRef}
      style={{ height: 600, overflowY: "auto", position: "relative" }}
      role="list"
      aria-label="virtualized list"
    >
      {/* Spacer that gives the scrollbar the correct track height */}
      <div style={{ height: totalSize, position: "relative" }}>
        {virtualItems.map((vItem) => {
          const row = items[vItem.index];
          if (!row) return null;
          return (
            <div
              key={vItem.key}
              role="listitem"
              style={{
                position: "absolute",
                top: vItem.start,
                height: vItem.size,
                width: "100%",
                display: "flex",
                alignItems: "center",
                padding: "0 16px",
                boxSizing: "border-box",
              }}
            >
              {row.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}
