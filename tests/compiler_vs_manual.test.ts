/**
 * @file compiler_vs_manual.test.ts
 * @description Tests for compiler vs manual optimization classification utilities.
 */

import { describe, expect, it } from "vitest";
import {
  classifyCompilerHandling,
  type CompilerLimitation,
} from "../patterns/01_compiler_vs_manual/compiler_limitations";
import {
  classifyMemoNeed,
  groupByFirstChar,
  type MemoScenario,
} from "../patterns/01_compiler_vs_manual/when_to_memo";

// ---------------------------------------------------------------------------
// classifyMemoNeed
// ---------------------------------------------------------------------------

describe("classifyMemoNeed", () => {
  const manualScenarios: MemoScenario[] = [
    "external_subscription",
    "ref_mutation",
    "unstable_function_prop",
  ];

  const compilerScenarios: MemoScenario[] = [
    "local_derived_value",
    "simple_jsx_transform",
  ];

  it.each(manualScenarios)(
    'returns "manual" for scenario "%s"',
    (scenario) => {
      expect(classifyMemoNeed(scenario)).toBe("manual");
    }
  );

  it.each(compilerScenarios)(
    'returns "compiler" for scenario "%s"',
    (scenario) => {
      expect(classifyMemoNeed(scenario)).toBe("compiler");
    }
  );

  it("covers all 5 scenarios", () => {
    const all: MemoScenario[] = [
      "external_subscription",
      "ref_mutation",
      "unstable_function_prop",
      "local_derived_value",
      "simple_jsx_transform",
    ];
    expect(all.every((s) => ["manual", "compiler"].includes(classifyMemoNeed(s)))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// classifyCompilerHandling
// ---------------------------------------------------------------------------

describe("classifyCompilerHandling", () => {
  const limitations: CompilerLimitation[] = [
    "class_component",
    "hoc_in_render",
    "dynamic_prop_access",
    "conditional_hook",
  ];

  const handled: CompilerLimitation[] = [
    "function_component",
    "hook_at_top_level",
  ];

  it.each(limitations)(
    'returns "limitation" for pattern "%s"',
    (pattern) => {
      expect(classifyCompilerHandling(pattern)).toBe("limitation");
    }
  );

  it.each(handled)(
    'returns "handled" for pattern "%s"',
    (pattern) => {
      expect(classifyCompilerHandling(pattern)).toBe("handled");
    }
  );
});

// ---------------------------------------------------------------------------
// groupByFirstChar
// ---------------------------------------------------------------------------

describe("groupByFirstChar", () => {
  it("groups items by the first character of their value", () => {
    const items = [
      { id: 1, value: "apple" },
      { id: 2, value: "avocado" },
      { id: 3, value: "banana" },
    ];
    const result = groupByFirstChar(items);
    expect(result.get("A")?.length).toBe(2);
    expect(result.get("B")?.length).toBe(1);
  });

  it("returns an empty map for an empty array", () => {
    expect(groupByFirstChar([]).size).toBe(0);
  });

  it("groups items with empty value under '#'", () => {
    const items = [{ id: 1, value: "" }];
    const result = groupByFirstChar(items);
    expect(result.has("#")).toBe(true);
  });

  it("uppercases keys", () => {
    const items = [{ id: 1, value: "zebra" }];
    const result = groupByFirstChar(items);
    expect(result.has("Z")).toBe(true);
    expect(result.has("z")).toBe(false);
  });
});
