/**
 * @file when_to_memo.tsx
 * @description Concrete examples of situations where the React 19 Compiler
 * CANNOT automatically memoize and you still need manual useMemo / useCallback.
 *
 * The compiler performs static analysis at build-time. Anything that escapes
 * its static view — external subscriptions, refs mutated outside React,
 * third-party class instances — requires the developer to opt in manually.
 *
 * Run the pattern in isolation; no DOM required.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type Item = { id: number; value: string };

// ---------------------------------------------------------------------------
// PATTERN 1 — Unstable external subscription
//
// The compiler has no visibility into what `subscribe` returns.  If the
// callback closes over React state, the compiler cannot guarantee that
// the identity is stable across renders, so it cannot memoize.
// You must use useCallback here.
// ---------------------------------------------------------------------------

/**
 * Simulates an external event bus (e.g. a Redux store, an RxJS subject,
 * or a WebSocket handler) that is NOT managed by React.
 */
interface ExternalBus {
  subscribe: (handler: (data: string) => void) => () => void;
}

const createMockBus = (): ExternalBus => {
  const listeners = new Set<(data: string) => void>();
  return {
    subscribe(handler) {
      listeners.add(handler);
      return () => listeners.delete(handler);
    },
  };
};

// A singleton bus that lives outside of React's tree.
const globalBus = createMockBus();

/**
 * Hook demonstrating that useCallback is still necessary when subscribing
 * to external systems that store the callback reference.
 *
 * Without useCallback every render would create a new `onData` reference,
 * causing the subscription to be torn down and re-created on every render —
 * potentially causing missed events, performance issues, or memory leaks.
 *
 * The React 19 Compiler cannot memoize this because it cannot reason about
 * what `globalBus.subscribe` will do with the callback reference.
 *
 * @example
 * const { messages } = useExternalBusSubscription();
 */
export function useExternalBusSubscription(): { messages: string[] } {
  const [messages, setMessages] = useState<string[]>([]);

  // ✅ Still required in React 19 — compiler cannot see into `globalBus`
  const onData = useCallback((data: string) => {
    setMessages((prev) => [...prev, data]);
  }, []);

  useEffect(() => {
    const unsubscribe = globalBus.subscribe(onData);
    return unsubscribe;
  }, [onData]);

  return { messages };
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Mutable ref holding a derived value
//
// If you use a ref to cache a value imperatively (e.g., to avoid stale
// closures in event listeners), the compiler cannot track that mutation.
// useMemo is needed to ensure the cached value is valid.
// ---------------------------------------------------------------------------

/**
 * Utility that classifies items by their first character.
 * Expensive O(n) work that should be memoized.
 */
export function groupByFirstChar(items: Item[]): Map<string, Item[]> {
  const map = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.value[0]?.toUpperCase() ?? "#";
    const bucket = map.get(key) ?? [];
    bucket.push(item);
    map.set(key, bucket);
  }
  return map;
}

/**
 * Hook that caches a grouped map AND exposes it through a ref so it can be
 * read synchronously inside a non-React callback (e.g., a canvas draw loop).
 *
 * The ref assignment happens inside useMemo's callback so the ref is always
 * in sync.  Without useMemo the grouping runs on every render; without the
 * ref the canvas loop would close over a stale value.
 *
 * @example
 * const { groupedRef } = useGroupedItems(items);
 * drawCanvas(() => groupedRef.current);
 */
export function useGroupedItems(
  items: Item[]
): { grouped: Map<string, Item[]>; groupedRef: React.RefObject<Map<string, Item[]>> } {
  // ✅ Still required — compiler cannot memoize across ref mutations
  const grouped = useMemo(() => groupByFirstChar(items), [items]);

  const groupedRef = useRef<Map<string, Item[]>>(grouped);
  groupedRef.current = grouped; // keep ref in sync imperatively

  return { grouped, groupedRef };
}

// ---------------------------------------------------------------------------
// PATTERN 3 — Derived sort that depends on a comparator prop
//
// Props that are functions (comparators, formatters, validators) may or may
// not be stable depending on how the parent declares them.  If the parent
// creates them inline without useMemo/useCallback, the compiler still cannot
// make the child's derived computation stable without explicit memoization.
// ---------------------------------------------------------------------------

export type Comparator<T> = (a: T, b: T) => number;

/**
 * Returns a sorted copy of `items` according to the provided comparator.
 *
 * If `comparator` identity changes on every parent render (common with
 * inline arrow functions passed as props), memoizing here prevents cascading
 * re-renders of any child that consumes `sorted`.
 *
 * @example
 * const comparator = useCallback((a, b) => a.id - b.id, []);
 * const { sorted } = useSortedItems(items, comparator);
 */
export function useSortedItems<T>(
  items: T[],
  comparator: Comparator<T>
): { sorted: T[] } {
  // ✅ Still required when comparator is not guaranteed stable by the parent
  const sorted = useMemo(
    () => [...items].sort(comparator),
    [items, comparator]
  );
  return { sorted };
}

// ---------------------------------------------------------------------------
// Decision helper (used in tests)
// ---------------------------------------------------------------------------

export type MemoScenario =
  | "external_subscription"
  | "ref_mutation"
  | "unstable_function_prop"
  | "local_derived_value"
  | "simple_jsx_transform";

/**
 * Classifies whether a given scenario still requires manual memoization in
 * React 19 or whether the compiler handles it automatically.
 *
 * @returns `"manual"` if you must still use useMemo/useCallback,
 *          `"compiler"` if React 19 Compiler handles it.
 *
 * @example
 * classifyMemoNeed("external_subscription"); // => "manual"
 * classifyMemoNeed("simple_jsx_transform");  // => "compiler"
 */
export function classifyMemoNeed(
  scenario: MemoScenario
): "manual" | "compiler" {
  switch (scenario) {
    case "external_subscription":
    case "ref_mutation":
    case "unstable_function_prop":
      return "manual";
    case "local_derived_value":
    case "simple_jsx_transform":
      return "compiler";
  }
}
