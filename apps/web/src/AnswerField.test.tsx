import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AnswerField } from "./Student";
import type { Question } from "./lib/api";

const question: Question = {
  id: "q", skill_id: "s", prompt: "اختر الإجابة", kind: "multiple_choice",
  options: ["1/2", "2/3", "3/4"], hint: "", purpose: "practice",
};

describe("student answer formats", () => {
  it("shows selectable options and selected state", () => {
    const html = renderToStaticMarkup(<AnswerField question={question} value="2/3" onChange={() => {}} placeholder="" />);
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("2/3");
  });

  it("shows the two true/false choices", () => {
    const html = renderToStaticMarkup(<AnswerField question={{ ...question, kind: "true_false", options: [] }}
      value="" onChange={() => {}} placeholder="" />);
    expect(html).toContain("صحيح");
    expect(html).toContain("خطأ");
  });

  it("keeps written questions as labeled inputs", () => {
    const html = renderToStaticMarkup(<AnswerField question={{ ...question, kind: "text", options: [] }}
      value="" onChange={() => {}} placeholder="اكتب الإجابة" />);
    expect(html).toContain('aria-label="إجابتك"');
    expect(html).toContain("اكتب الإجابة");
  });
});
