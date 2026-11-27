import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Seal } from "./Seal";

describe("Seal feedback", () => {
  it("offers supportive incorrect-answer feedback", () => {
    const html = renderToStaticMarkup(<Seal mood="comfort" />);
    expect(html).toContain("الأخطاء جزء من التعلّم");
    expect(html).toContain("class=\"seal-art\"");
  });
  it("has an offline companion message", () => {
    expect(renderToStaticMarkup(<Seal mood="offline" />)).toContain(
      "انقطع الإنترنت؟",
    );
  });
  it("renders separate celebration and synchronization cues", () => {
    expect(renderToStaticMarkup(<Seal mood="correct" />)).toContain("seal-stars");
    expect(renderToStaticMarkup(<Seal mood="syncing" />)).toContain("seal-sync-ring");
    expect(renderToStaticMarkup(<Seal mood="returning" />)).toContain("اشتقت لك");
  });
});
