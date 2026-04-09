/**
 * @file code_splitting.tsx
 * @description Route-level and component-level code splitting with
 * React.lazy + Suspense.
 *
 * Code splitting is orthogonal to the React 19 Compiler: the compiler
 * optimises runtime re-renders, while code splitting reduces the initial
 * JavaScript payload downloaded by the browser.  Both are needed for a
 * fast application.
 *
 * Patterns covered:
 *   1. Route-level lazy loading
 *   2. Feature-flag-gated lazy components
 *   3. Preloading on hover / focus
 *   4. Error boundaries around lazy imports
 */

import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useMemo,
  useRef,
  type ComponentType,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RouteConfig {
  path: string;
  /**
   * Dynamic import factory.  Must return a module with a `default` export
   * that is a React component.
   *
   * @example
   * { path: "/dashboard", loader: () => import("./pages/Dashboard") }
   */
  loader: () => Promise<{ default: ComponentType<object> }>;
}

// ---------------------------------------------------------------------------
// PATTERN 1 — Route-level lazy loading
// ---------------------------------------------------------------------------

/**
 * Wraps a dynamic import in React.lazy and renders it inside a Suspense
 * boundary with a configurable fallback.
 *
 * Key insight: React.lazy must receive a function that returns a Promise
 * resolving to `{ default: Component }`.  Named exports require a wrapper.
 *
 * @example
 * const DashboardRoute = createLazyRoute(
 *   () => import("./pages/Dashboard"),
 *   <PageSkeleton />
 * );
 * <DashboardRoute />
 */
export function createLazyRoute(
  loader: () => Promise<{ default: ComponentType<object> }>,
  fallback: ReactNode = <DefaultSkeleton />
): ComponentType<object> {
  const LazyComponent = lazy(loader);

  function LazyRoute(props: object): ReactNode {
    return (
      <Suspense fallback={fallback}>
        <LazyComponent {...props} />
      </Suspense>
    );
  }

  LazyRoute.displayName = "LazyRoute";
  return LazyRoute;
}

function DefaultSkeleton(): ReactNode {
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      style={{ height: 200, background: "#f0f0f0", borderRadius: 4 }}
    />
  );
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Feature-flag-gated lazy component
//
// Useful when a feature is only available to a subset of users (A/B tests,
// enterprise tiers).  The component bundle is never downloaded for users
// who don't have the flag.
// ---------------------------------------------------------------------------

/**
 * Renders `lazyComponent` only when `enabled` is true, keeping the bundle
 * out of the initial download for users without the feature.
 *
 * @example
 * <FeatureGate
 *   enabled={flags.newDashboard}
 *   lazyComponent={() => import("./features/NewDashboard")}
 *   fallback={<OldDashboard />}
 * />
 */
export function FeatureGate({
  enabled,
  lazyComponent,
  fallback,
  loadingFallback = <DefaultSkeleton />,
}: {
  enabled: boolean;
  lazyComponent: () => Promise<{ default: ComponentType<object> }>;
  fallback: ReactNode;
  loadingFallback?: ReactNode;
}): ReactNode {
  // ✅ Memoize the lazy component so React.lazy is only called once per
  // unique `lazyComponent` reference.  Calling lazy() on every render
  // creates a new component type each time, which causes React to unmount
  // and remount the tree, losing all state.
  const Lazy = useMemo(() => lazy(lazyComponent), [lazyComponent]);

  if (!enabled) return fallback;

  return (
    <Suspense fallback={loadingFallback}>
      <Lazy />
    </Suspense>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 3 — Preloading on hover / focus
//
// Start the network request when the user *hovers* a navigation link so the
// component is already in the module cache by the time they click.
// ---------------------------------------------------------------------------

/**
 * Calls the dynamic import on the first `mouseenter` or `focus` event on the
 * wrapped element, warming the browser module cache before the user navigates.
 *
 * @example
 * <PreloadOnHover loader={() => import("./pages/Settings")}>
 *   <a href="/settings">Settings</a>
 * </PreloadOnHover>
 */
export function PreloadOnHover({
  loader,
  children,
}: {
  loader: () => Promise<unknown>;
  children: ReactNode;
}): ReactNode {
  const hasPreloaded = useRef(false);

  const preload = useCallback(() => {
    if (hasPreloaded.current) return;
    hasPreloaded.current = true;
    void loader();
  }, [loader]);

  return (
    <span onMouseEnter={preload} onFocus={preload}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 4 — Error boundary for lazy imports
//
// Network errors during dynamic import cause the Promise to reject.  Without
// an error boundary the whole tree unmounts.  This boundary offers a retry.
// ---------------------------------------------------------------------------

interface LazyErrorBoundaryState {
  error: Error | null;
}

/**
 * Error boundary that catches failures from lazy-loaded components and
 * renders a retry button instead of crashing the whole page.
 *
 * Must be a class component — error boundaries cannot be function components.
 *
 * @example
 * <LazyErrorBoundary>
 *   <Suspense fallback={<Spinner />}>
 *     <LazyDashboard />
 *   </Suspense>
 * </LazyErrorBoundary>
 */
export class LazyErrorBoundary extends Component<
  { children: ReactNode; fallbackMessage?: string },
  LazyErrorBoundaryState
> {
  constructor(props: { children: ReactNode; fallbackMessage?: string }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): LazyErrorBoundaryState {
    return { error };
  }

  handleRetry = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div role="alert">
          <p>{this.props.fallbackMessage ?? "Failed to load component."}</p>
          <p style={{ color: "#888", fontSize: 12 }}>{this.state.error.message}</p>
          <button onClick={this.handleRetry}>Retry</button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Utility: classify whether a split strategy is route-level or component-level
// ---------------------------------------------------------------------------

export type SplitStrategy =
  | "route_level"
  | "feature_flag"
  | "interaction_based"
  | "always_eager";

/**
 * Returns the recommended split strategy label given a scenario description.
 *
 * @example
 * recommendSplitStrategy("route_level"); // => "Lazy-load entire route bundle"
 */
export function recommendSplitStrategy(strategy: SplitStrategy): string {
  const map: Record<SplitStrategy, string> = {
    route_level: "Lazy-load entire route bundle",
    feature_flag: "Gate bundle download behind feature flag",
    interaction_based: "Preload on hover/focus, lazy render on click",
    always_eager: "Include in main bundle — used on every page above the fold",
  };
  return map[strategy];
}
