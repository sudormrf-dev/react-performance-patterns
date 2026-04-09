/**
 * @file compiler_limitations.tsx
 * @description Patterns that the React 19 Compiler cannot automatically
 * optimize, along with the recommended workaround for each case.
 *
 * The compiler performs escape analysis on React components and hooks.
 * Anything that breaks its static model — class components, certain HOC
 * patterns, dynamic property access, or third-party library integration —
 * falls outside compiler coverage.
 *
 * Each section documents:
 *   WHY the compiler cannot handle it
 *   WORKAROUND the recommended React 19 approach
 */

import { memo, useMemo, type ComponentType, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// LIMITATION 1 — Class components
//
// WHY: The compiler only analyses function components and custom hooks.
// Class components use `this` for state and lifecycle, which the compiler's
// IR (intermediate representation) does not model.
//
// WORKAROUND: Wrap the class component in a thin function-component shell
// that can be compiled, or migrate to function components.
// ---------------------------------------------------------------------------

/**
 * Legacy class component — the compiler ignores it entirely.
 * Any props changes will cause a full re-render with no memoization.
 *
 * @example
 * // Before migration — no compiler optimization
 * <LegacyCounter initialCount={0} />
 */
// NOTE: Class components are intentionally shown as a plain object here
// to avoid needing `React.Component` import gymnastics in strict mode.
// In a real codebase this would extend React.Component.
export type LegacyCounterProps = { initialCount: number };

/**
 * Thin function-component wrapper that the compiler CAN optimize.
 * Delegates rendering to LegacyCounterProps-compatible JSX while allowing
 * the parent tree to benefit from compiler memoization.
 *
 * Pattern: "compiler-friendly shell around a class component"
 *
 * @example
 * <CompilerFriendlyShell initialCount={5} label="clicks" />
 */
export function CompilerFriendlyShell({
  initialCount,
  label,
}: LegacyCounterProps & { label: string }): ReactNode {
  // ✅ This wrapper is visible to the compiler.
  // Any derived values computed here benefit from auto-memoization.
  const displayLabel = label.trim().toUpperCase();
  return (
    <div data-testid="shell">
      <span>{displayLabel}</span>
      <span>{initialCount}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// LIMITATION 2 — Higher-Order Components that wrap with dynamic keys
//
// WHY: HOCs that return a *new component type* on every call break the
// compiler's assumption that component identity is stable.  The compiler
// tracks per-component memos; if the component type changes each render,
// all memos are invalidated.
//
// WORKAROUND: Define the HOC result outside the render path (module scope
// or useMemo), or switch to render props / hooks.
// ---------------------------------------------------------------------------

/**
 * ❌ Anti-pattern: HOC called inside a render function.
 *
 * Every parent render creates a NEW component type, wiping React's fiber
 * state and forcing the compiler to treat the output as unknown.
 *
 * @example
 * // WRONG — called inside render
 * function Parent() {
 *   const Wrapped = withLogging(MyComponent); // new type each render!
 *   return <Wrapped />;
 * }
 */
export function withLogging<P extends object>(
  WrappedComponent: ComponentType<P>
): ComponentType<P> {
  // Using memo here so the wrapped component itself benefits from
  // compiler-level memoization when the HOC is called at module scope.
  const Logged = memo(function LoggedComponent(props: P) {
    // In production you would use a proper logger.
    return <WrappedComponent {...props} />;
  });
  Logged.displayName = `WithLogging(${WrappedComponent.displayName ?? WrappedComponent.name})`;
  return Logged;
}

/**
 * ✅ Correct usage: HOC called at module scope so the component type is
 * stable across renders.
 *
 * @example
 * const LoggedButton = withLogging(Button); // defined once, module scope
 * function Parent() {
 *   return <LoggedButton label="click me" />;
 * }
 */

// ---------------------------------------------------------------------------
// LIMITATION 3 — Dynamic property access on `props`
//
// WHY: `props[dynamicKey]` prevents the compiler from statically determining
// which prop is being read, so it cannot create granular dependency tracking.
//
// WORKAROUND: Destructure known keys explicitly, or pre-compute the value
// with useMemo with an explicit dependency list.
// ---------------------------------------------------------------------------

export type DynamicProps = {
  firstName: string;
  lastName: string;
  preferredName: string;
};

type NameKey = keyof DynamicProps;

/**
 * Returns the display name for a user based on a runtime-determined key.
 *
 * Because `key` is dynamic the compiler cannot inline the prop access into
 * its dependency graph, so we use useMemo with an explicit dep list.
 *
 * @example
 * const name = useDynamicName(
 *   { firstName: "Ada", lastName: "Lovelace", preferredName: "Ada" },
 *   "preferredName"
 * );
 * // => "Ada"
 */
export function useDynamicName(props: DynamicProps, key: NameKey): string {
  // ✅ useMemo with explicit deps compensates for dynamic property access
  return useMemo(() => props[key], [props, key]);
}

// ---------------------------------------------------------------------------
// LIMITATION 4 — Conditional hook calls (already a Rules-of-Hooks violation,
// but worth documenting because the compiler explicitly bails out)
//
// WHY: The compiler requires a statically-known hook call order.  Any
// conditional hook call causes the compiler to skip the entire component.
//
// WORKAROUND: Move the condition inside the hook or split into two
// components rendered conditionally at the parent level.
// ---------------------------------------------------------------------------

/**
 * Safe wrapper that encapsulates conditional logic INSIDE the hook body,
 * satisfying both Rules of Hooks and the compiler's static analysis.
 *
 * @example
 * const label = useConditionalLabel(true, "active", "inactive");
 * // => "ACTIVE"
 */
export function useConditionalLabel(
  condition: boolean,
  trueLabel: string,
  falseLabel: string
): string {
  // ✅ The condition is inside useMemo, not around a hook call.
  return useMemo(
    () => (condition ? trueLabel : falseLabel).toUpperCase(),
    [condition, trueLabel, falseLabel]
  );
}

// ---------------------------------------------------------------------------
// Classification utility (used in tests)
// ---------------------------------------------------------------------------

export type CompilerLimitation =
  | "class_component"
  | "hoc_in_render"
  | "dynamic_prop_access"
  | "conditional_hook"
  | "function_component"
  | "hook_at_top_level";

/**
 * Returns whether a given pattern is a compiler limitation that requires
 * manual intervention, or a pattern the compiler handles correctly.
 *
 * @example
 * classifyCompilerHandling("class_component"); // => "limitation"
 * classifyCompilerHandling("function_component"); // => "handled"
 */
export function classifyCompilerHandling(
  pattern: CompilerLimitation
): "limitation" | "handled" {
  switch (pattern) {
    case "class_component":
    case "hoc_in_render":
    case "dynamic_prop_access":
    case "conditional_hook":
      return "limitation";
    case "function_component":
    case "hook_at_top_level":
      return "handled";
  }
}
