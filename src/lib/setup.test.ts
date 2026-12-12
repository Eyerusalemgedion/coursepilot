import { describe, expect, it } from "vitest";
import { firstOpenStep, nextSetupStep, parseSetupStep, safeSetupReturn, setupChecklist } from "./setup";

const empty = { institutions: [], programs: [], currentTerms: [], hasOtherTerms: false, activeCourses: 0 };

describe("setup checklist", () => {
  it("starts with nothing done and points at the institution step", () => {
    const items = setupChecklist(empty);
    expect(items.map((i) => i.done)).toEqual([false, false, false, false]);
    expect(firstOpenStep(items)).toBe("institution");
  });

  it("is worked out from the student's rows", () => {
    const items = setupChecklist({ institutions: ["AAU"], programs: ["Computer Science"], currentTerms: [], hasOtherTerms: true, activeCourses: 3 });
    expect(items.map((i) => [i.step, i.done, i.detail])).toEqual([
      ["institution", true, "AAU"],
      ["program", true, "Computer Science"],
      ["term", false, "None of your terms covers today"],
      ["courses", true, "3 courses"],
    ]);
    expect(firstOpenStep(items)).toBe("term");
  });

  it("is complete when every step has data", () => {
    const items = setupChecklist({ institutions: ["AAU"], programs: ["CS"], currentTerms: ["Semester I"], hasOtherTerms: false, activeCourses: 1 });
    expect(firstOpenStep(items)).toBeNull();
    expect(items[3].detail).toBe("1 course");
  });
});

describe("setup steps", () => {
  it("parses only known steps", () => {
    expect(parseSetupStep("program")).toBe("program");
    expect(parseSetupStep("done")).toBe("done");
    expect(parseSetupStep("admin")).toBeNull();
    expect(parseSetupStep(undefined)).toBeNull();
  });

  it("moves in order and ends with done", () => {
    expect(nextSetupStep("institution")).toBe("program");
    expect(nextSetupStep("courses")).toBe("done");
  });

  it("accepts only setup pages as return targets", () => {
    expect(safeSetupReturn("/setup?step=term")).toBe("/setup?step=term");
    expect(safeSetupReturn("https://evil.example/setup?step=term")).toBeNull();
    expect(safeSetupReturn("/setup?step=term&x=1")).toBeNull();
    expect(safeSetupReturn("//evil.example")).toBeNull();
  });
});
