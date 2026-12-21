import { describe, expect, it } from "vitest";

import { planProblem } from "./rules.ts";

describe("what German law refuses in a plan", () => {
  const plan = { profile: "de", period: "month", every: 1, minimum: null, ends: null };
  it("a first minimum term of more than 24 months, however it is paid", () => {
    expect(planProblem({ ...plan, minimum: 24 })).toBeNull();
    expect(planProblem({ ...plan, minimum: 25 })).toBe("long");
    expect(planProblem({ ...plan, period: "year", minimum: 3, ends: 3 })).toBe("long");
    expect(planProblem({ ...plan, every: 6, minimum: 5 })).toBe("long");
  });
  it("a year that renews for another year, unless it ends", () => {
    expect(planProblem({ ...plan, period: "year" })).toBe("yearly");
    expect(planProblem({ ...plan, every: 12 })).toBe("yearly");
    expect(planProblem({ ...plan, period: "year", ends: 1 })).toBeNull();
  });
  it("and nothing of it elsewhere", () => {
    expect(planProblem({ ...plan, profile: "us", period: "year", minimum: 5 })).toBeNull();
  });
});
