/**
 * @file ssr_hydration_errors.tsx
 * @description Common SSR hydration mismatch patterns and how to fix them.
 *
 * Hydration errors occur when the HTML rendered on the server differs from
 * what React renders on the client during hydration.  React 19 improves
 * hydration error messages but the root causes remain the same.
 *
 * Patterns covered:
 *   1. Date/time rendering (server vs client timezone)
 *   2. Random / non-deterministic values
 *   3. Browser-only APIs (window, localStorage)
 *   4. suppressHydrationWarning — when it's acceptable
 *   5. useId for stable IDs across server and client
 */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// PATTERN 1 — Date/time rendering
//
// PROBLEM: Server renders in UTC (or whatever TZ the container uses);
// client renders in the user's local timezone.  The HTML differs → hydration
// mismatch.
//
// SOLUTION: Render a placeholder on both server and client, then fill in the
// localised time after hydration in a useEffect.
// ---------------------------------------------------------------------------

/**
 * Renders a formatted date string that is consistent between SSR and CSR.
 *
 * On the server (and during initial hydration) the UTC ISO string is
 * rendered.  After hydration, useEffect replaces it with the local string.
 * This avoids any hydration mismatch while still showing a useful value.
 *
 * @example
 * <HydrationSafeDate date={post.createdAt} />
 */
export function HydrationSafeDate({ date }: { date: Date | string }): ReactNode {
  const d = typeof date === "string" ? new Date(date) : date;

  // Safe server/initial-render value — ISO string is timezone-neutral
  const [display, setDisplay] = useState<string>(d.toISOString());

  useEffect(() => {
    // Runs only on client after hydration — safe to use locale-aware format
    setDisplay(
      d.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    );
  }, [d]);

  return <time dateTime={d.toISOString()}>{display}</time>;
}

// ---------------------------------------------------------------------------
// PATTERN 2 — Browser-only values (window dimensions, localStorage)
//
// PROBLEM: Accessing window.innerWidth on the server throws ReferenceError;
// even if guarded, the server renders "unknown" while the client renders "1440".
//
// SOLUTION: Always render the SSR-safe value first; hydrate then update.
// ---------------------------------------------------------------------------

/**
 * Hook that returns the current viewport width, SSR-safe.
 *
 * Returns `null` on the server and on the first client render (so both match),
 * then updates to the real width after hydration.
 *
 * @example
 * const width = useViewportWidth();
 * const cols = width === null ? 1 : width > 768 ? 3 : 1;
 */
export function useViewportWidth(): number | null {
  const [width, setWidth] = useState<number | null>(null);

  useEffect(() => {
    const update = (): void => setWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return width;
}

// ---------------------------------------------------------------------------
// PATTERN 3 — useId for stable form element IDs
//
// PROBLEM: Generating IDs with Math.random() or incrementing counters
// produces different values on server vs client.
//
// SOLUTION: useId generates a stable ID that matches between server and client.
// ---------------------------------------------------------------------------

/**
 * Accessible input field that uses useId to generate a stable
 * label↔input association across SSR and CSR.
 *
 * @example
 * <LabelledInput label="Email address" type="email" />
 */
export function LabelledInput({
  label,
  type = "text",
}: {
  label: string;
  type?: string;
}): ReactNode {
  // ✅ useId produces the same value on server and client
  const id = useId();

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 4 — suppressHydrationWarning (and when NOT to use it)
//
// suppressHydrationWarning tells React to ignore content differences on a
// specific element.  It is appropriate for intentionally dynamic values
// (e.g., a counter updated by browser extensions, or an ad slot).
//
// DO NOT use it to silence legitimate hydration bugs.
// ---------------------------------------------------------------------------

/**
 * Renders a "last updated" timestamp that is intentionally different on
 * each page load and therefore legitimately suppresses hydration warnings.
 *
 * This is a valid use of suppressHydrationWarning because the element's
 * content is always replaced immediately after hydration anyway.
 *
 * @example
 * <LiveTimestamp />
 */
export function LiveTimestamp(): ReactNode {
  const [ts, setTs] = useState<string>("—");

  // Use useLayoutEffect to update before the browser paints, minimising flash
  useLayoutEffect(() => {
    setTs(new Date().toLocaleTimeString());
    const id = setInterval(() => setTs(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    // suppressHydrationWarning is acceptable here because the value is
    // intentionally non-deterministic and replaced synchronously on mount.
    <span suppressHydrationWarning>{ts}</span>
  );
}

// ---------------------------------------------------------------------------
// PATTERN 5 — Client-only component mounting guard
//
// For components that use exclusively browser APIs and cannot be SSR'd at
// all (e.g., WebGL canvas, Mapbox), render nothing on the server and mount
// after hydration.
// ---------------------------------------------------------------------------

/**
 * Renders `children` only after the component has mounted on the client.
 * On the server — and during the initial hydration pass — renders `fallback`
 * (default: null) to ensure HTML parity.
 *
 * @example
 * <ClientOnly fallback={<MapPlaceholder />}>
 *   <WebGLMap center={[48.8566, 2.3522]} />
 * </ClientOnly>
 */
export function ClientOnly({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}): ReactNode {
  const [mounted, setMounted] = useState(false);
  const ref = useRef(false);

  useEffect(() => {
    if (!ref.current) {
      ref.current = true;
      setMounted(true);
    }
  }, []);

  return mounted ? children : fallback;
}

// ---------------------------------------------------------------------------
// Classification utility
// ---------------------------------------------------------------------------

export type HydrationMismatchCause =
  | "timezone_date"
  | "random_value"
  | "browser_api"
  | "incremental_id"
  | "deterministic_static";

/**
 * Classifies whether a given source of content is likely to cause a
 * hydration mismatch.
 *
 * @example
 * classifyHydrationRisk("timezone_date");      // => "mismatch"
 * classifyHydrationRisk("deterministic_static"); // => "safe"
 */
export function classifyHydrationRisk(
  cause: HydrationMismatchCause
): "mismatch" | "safe" {
  switch (cause) {
    case "timezone_date":
    case "random_value":
    case "browser_api":
    case "incremental_id":
      return "mismatch";
    case "deterministic_static":
      return "safe";
  }
}
