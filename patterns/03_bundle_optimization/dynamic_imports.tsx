/**
 * @file dynamic_imports.tsx
 * @description Advanced dynamic import patterns beyond basic React.lazy:
 * named exports, import maps, conditional platform loading, and
 * chunk naming hints for Vite/webpack.
 *
 * These patterns control *when* and *how* JavaScript modules are fetched,
 * which is independent of React rendering optimizations.
 */

import { lazy, Suspense, type ComponentType, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// PATTERN 1 — Named export wrapping
//
// React.lazy only accepts `{ default: Component }`.  Libraries that use named
// exports require a thin re-export wrapper.
// ---------------------------------------------------------------------------

/**
 * Creates a React.lazy-compatible loader from a module that exports the
 * component under a named (non-default) key.
 *
 * @param importFn - Dynamic import returning a module object
 * @param exportName - The named export key to use as the default
 *
 * @example
 * const LazyDatePicker = lazyNamedExport(
 *   () => import("@my-org/ui"),
 *   "DatePicker"
 * );
 */
export function lazyNamedExport<K extends string>(
  importFn: () => Promise<Record<K, ComponentType<object>>>,
  exportName: K
): ReturnType<typeof lazy> {
  return lazy(async () => {
    const mod = await importFn();
    return { default: mod[exportName] };
  });
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Chunk naming hints
//
// Vite and webpack honour the `/* @vite-ignore */` and `/* webpackChunkName */`
// magic comments inside dynamic imports.  Named chunks make bundle analysis
// much easier and allow HTTP/2 push targeting.
// ---------------------------------------------------------------------------

/**
 * Demonstrates chunk naming hints for Vite and webpack.
 *
 * The comments are processed at build time by the bundler.
 * TypeScript is not aware of them; they are purely bundler metadata.
 *
 * @example
 * const Charts = loadChartLibrary(); // chunk: "vendor-charts"
 */
export function loadChartLibrary(): Promise<{ default: ComponentType<object> }> {
  // Vite uses /* @vite-chunk-name: "vendor-charts" */ (example convention)
  // webpack uses /* webpackChunkName: "vendor-charts" */
  // The actual import path would be a real library in production, e.g.:
  //   import(/* webpackChunkName: "vendor-charts" */ "recharts")
  // We return a pre-resolved Promise here so the pattern is self-contained.
  return Promise.resolve({ default: _mockChartModuleDefault });
}

// ---------------------------------------------------------------------------
// PATTERN 3 — Platform-conditional loading
//
// Load a heavier implementation on desktop and a lighter one on mobile.
// This keeps mobile bundles small without duplicating component logic.
// ---------------------------------------------------------------------------

/**
 * Returns a lazy component factory that selects the implementation based on
 * whether the user is on a touch device.
 *
 * In a real app the two loaders would point to different bundle paths.
 *
 * @example
 * const Editor = createPlatformLazy(
 *   () => import("./RichTextEditor"),     // desktop (heavier)
 *   () => import("./SimpleTextarea"),     // mobile (lighter)
 * );
 * <Editor />
 */
export function createPlatformLazy(
  desktopLoader: () => Promise<{ default: ComponentType<object> }>,
  mobileLoader: () => Promise<{ default: ComponentType<object> }>
): ComponentType<object> {
  const isTouchDevice =
    typeof window !== "undefined" &&
    ("ontouchstart" in window || navigator.maxTouchPoints > 0);

  const Lazy = lazy(isTouchDevice ? mobileLoader : desktopLoader);

  function PlatformComponent(props: object): ReactNode {
    return (
      <Suspense fallback={null}>
        <Lazy {...props} />
      </Suspense>
    );
  }

  PlatformComponent.displayName = "PlatformComponent";
  return PlatformComponent;
}

// ---------------------------------------------------------------------------
// PATTERN 4 — Import waterfall prevention via parallel preloading
//
// When multiple heavy components are needed on the same page, trigger all
// their imports in parallel before the Suspense boundary renders.
// ---------------------------------------------------------------------------

/**
 * Kicks off multiple dynamic imports simultaneously so they download in
 * parallel rather than sequentially (waterfall).
 *
 * Call this function as early as possible — ideally when the route becomes
 * active or when the user's intent is detected.
 *
 * @returns Void Promise that resolves when all modules are cached.
 *
 * @example
 * // In a route's loader or an onMouseEnter handler:
 * await preloadModules([
 *   () => import("./HeavyChart"),
 *   () => import("./DataGrid"),
 *   () => import("./FilterPanel"),
 * ]);
 */
export async function preloadModules(
  loaders: Array<() => Promise<unknown>>
): Promise<void> {
  await Promise.all(loaders.map((load) => load()));
}

// ---------------------------------------------------------------------------
// Inline mock component used by loadChartLibrary above.
// In production code this would be replaced by a real library import.
// ---------------------------------------------------------------------------

export const _mockChartModuleDefault: ComponentType<object> = function MockChart() {
  return <div>Chart</div>;
};
