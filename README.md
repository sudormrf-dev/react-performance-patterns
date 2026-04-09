# react-performance-patterns

[![CI](https://github.com/OWNER/react-performance-patterns/actions/workflows/ci.yml/badge.svg)](https://github.com/OWNER/react-performance-patterns/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)

**React 19's compiler changes everything. Here's what still matters — and what you can stop worrying about.**

The React 19 Compiler auto-memoizes components and hooks at build time, making `useMemo` and `useCallback` unnecessary in the majority of cases. But many developers are confused: does this mean optimization is over? What about list virtualization? SSR hydration? Bundle splitting?

This cookbook answers those questions with concrete, runnable patterns organized by category.

---

## The Before / After

### React 18 — manual memoization everywhere

```tsx
// React 18: you write this by hand on every component
const sortedItems = useMemo(
  () => [...items].sort((a, b) => a.name.localeCompare(b.name)),
  [items]
);

const handleSelect = useCallback(
  (id: string) => setSelected(id),
  [setSelected]
);

const MemoizedRow = memo(({ item, onSelect }) => (
  <div onClick={() => onSelect(item.id)}>{item.name}</div>
));
```

### React 19 — compiler handles the common case

```tsx
// React 19 with Compiler: write natural code, compiler memoizes automatically
function ItemList({ items }: { items: Item[] }) {
  const [selected, setSelected] = useState<string | null>(null);

  // Compiler sees this is derived from `items` → memoizes automatically
  const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name));

  // Compiler sees this closes over setSelected (stable) → stable identity
  const handleSelect = (id: string) => setSelected(id);

  return sorted.map((item) => (
    // Compiler sees Row only re-renders when item/handleSelect change
    <Row key={item.id} item={item} onSelect={handleSelect} />
  ));
}
```

**But you still need manual memoization when:**
- Subscribing to external systems (WebSockets, Redux, RxJS)
- Using mutable refs that escape React's model
- Passing callbacks to third-party components that compare by reference
- Running expensive pure computations (e.g., sorting / grouping large datasets) — the compiler eliminates unnecessary re-renders, but it still re-executes the computation on every render it does allow; `useMemo` skips the work entirely when inputs have not changed

---

## Decision Tree: manual optimization vs. compiler

```
Does the value cross a React boundary into an external system?
├── Yes (subscriptions, DOM event listeners, canvas, WebGL)
│   └── Use useCallback / useMemo manually ✍️
└── No
    ├── Is it a class component?
    │   └── Compiler ignores it → wrap in a function-component shell ✍️
    ├── Is the hook call conditional?
    │   └── Refactor so condition is inside the hook, not around it ✍️
    └── Everything else
        └── Let the React 19 Compiler handle it ✅
```

---

## React 18 vs React 19 — Optimization Comparison

| Pattern | React 18 | React 19 |
|---------|----------|----------|
| Prevent re-renders | `memo()` + `useMemo` + `useCallback` on every component | Compiler handles function components automatically |
| Derived values | `useMemo(() => compute(x), [x])` everywhere | Write `const y = compute(x)` — compiler memoizes; still use `useMemo` explicitly for expensive computations (sort, filter on large arrays) |
| Stable callbacks | `useCallback((v) => set(v), [set])` everywhere | Compiler inlines stable callbacks |
| External subscriptions | Manual `useCallback` | Still manual — compiler can't see external systems |
| Class components | Manual `memo` / `PureComponent` | Still manual — compiler skips class components |
| List virtualization | Library + manual memo on row component | Library (DOM node count) + compiler (row renders) |
| Bundle splitting | `React.lazy` + `Suspense` | Same — unchanged in React 19 |
| SSR hydration | `useEffect` defer + `useId` | Same API, better hydration error messages |
| Data fetching | `useEffect` + loading state | `use(promise)` + `Suspense` |
| Streaming SSR | `renderToPipeableStream` | Same API — selective hydration was introduced in React 18, unchanged in 19 |

---

## Patterns

### [01 · Compiler vs Manual Memoization](./patterns/01_compiler_vs_manual/)

- **`when_to_memo.tsx`** — Three concrete scenarios where the compiler cannot help:
  - External bus subscriptions (WebSockets, Redux)
  - Mutable refs holding derived values used outside React
  - Unstable comparator functions passed as props

- **`compiler_limitations.tsx`** — Four patterns the compiler cannot optimize:
  - Class components (compiler is function-component only)
  - HOCs created inside a render function (unstable component identity)
  - Dynamic property access (`props[dynamicKey]`)
  - Conditional hook calls (already a Rules violation; compiler bails)

### [02 · List Virtualization](./patterns/02_list_virtualization/)

The compiler eliminates unnecessary re-renders, but it cannot remove DOM nodes. Rendering 10,000 rows still creates 10,000 DOM nodes. Virtualization is still required for large lists.

- **`tanstack_virtual_patterns.tsx`** — Self-contained implementation of the TanStack Virtual algorithm (binary search, overscan, ResizeObserver), matching the `@tanstack/react-virtual` API so you can swap in the real package
- **`infinite_scroll.tsx`** — IntersectionObserver sentinel pattern for incremental loading, with a mock fetch factory for tests

### [03 · Bundle Optimization](./patterns/03_bundle_optimization/)

The compiler optimises runtime re-renders. Bundle splitting reduces the initial JavaScript payload. Both matter — they operate at different layers.

- **`code_splitting.tsx`** — `React.lazy` + `Suspense`, feature-flag gating, preload-on-hover, `LazyErrorBoundary`
- **`dynamic_imports.tsx`** — Named export wrapping, chunk naming hints, platform-conditional loading, parallel preloading
- **`bundle_analysis.md`** — Tool setup (rollup-plugin-visualizer, webpack-bundle-analyzer), what to look for, target budgets

### [04 · SSR Hydration](./patterns/04_hydration/)

- **`ssr_hydration_errors.tsx`** — Five hydration mismatch causes and fixes: timezone-safe dates, `useViewportWidth`, `useId`, `suppressHydrationWarning` (and when NOT to use it), `ClientOnly` mount guard
- **`streaming_ssr.tsx`** — Shell/content split, independent Suspense boundaries for concurrent data streams, selective hydration demo

### [05 · Data Fetching](./patterns/05_data_fetching/)

- **`waterfall_elimination.tsx`** — Sequential vs parallel `Promise.all`, render-as-you-fetch with `prefetchProfileResources`, parallel Suspense siblings
- **`suspense_data.tsx`** — React 19 `use()` hook patterns: reading Promises, conditional `use()`, `use()` with Context, refetchable resources via Promise state replacement

---

## Quick start

```bash
git clone https://github.com/OWNER/react-performance-patterns
cd react-performance-patterns
npm install
npm run typecheck  # TypeScript strict mode
npm test           # vitest — 76+ assertions, no DOM needed
```

---

## Project structure

```
react-performance-patterns/
├── patterns/
│   ├── 01_compiler_vs_manual/   when useMemo is still needed
│   ├── 02_list_virtualization/  DOM-node-count problem
│   ├── 03_bundle_optimization/  initial load performance
│   ├── 04_hydration/            SSR correctness
│   └── 05_data_fetching/        waterfall elimination & use()
└── tests/                       vitest — logic only, no DOM
```

Each `.tsx` file is self-contained with JSDoc comments and a `@example` block. No shared state between patterns.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Key rules:
- TypeScript strict mode, no `any`
- Self-contained pattern files (no cross-pattern imports)
- No real external dependencies in pattern code
- Tests required for every utility function

---

## License

[MIT](./LICENSE)
