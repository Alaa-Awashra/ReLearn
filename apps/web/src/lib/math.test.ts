import { describe, expect, it } from "vitest";
import { checkMathAnswer } from "./math";

describe("offline mathematical answer validation", () => {
  it("accepts Arabic digits and equivalent fraction forms", () => {
    expect(checkMathAnswer("1/2", "١/٢")).toBe(true);
    expect(checkMathAnswer("1/2", "2/4")).toBe(true);
    expect(checkMathAnswer("1/2", "0.5")).toBe(true);
    expect(checkMathAnswer("1/2", "(1+1)/4")).toBe(true);
  });

  it("rejects incorrect, unsafe, or excessive expressions", () => {
    expect(checkMathAnswer("1/2", "3/4")).toBe(false);
    expect(checkMathAnswer("1/2", "1/0")).toBe(false);
    expect(checkMathAnswer("1/0", "1/0")).toBe(false);
    expect(checkMathAnswer("1/2", "2**10")).toBe(false);
    expect(checkMathAnswer("1/2", "alert(1)")).toBe(false);
    expect(checkMathAnswer("1/2", "1".repeat(80))).toBe(false);
  });

  it("preserves exact text choices", () => {
    expect(checkMathAnswer("صحيح", "صحيح")).toBe(true);
    expect(checkMathAnswer("صحيح", "خطأ")).toBe(false);
  });
});
