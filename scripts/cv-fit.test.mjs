import { describe, expect, it } from "vitest";
import { parseOverflow, withFitProbe } from "./cv-fit.mjs";

describe("parseOverflow", () => {
  it("reads a page that fits", () => {
    expect(parseOverflow('<body data-overflow="0">')).toBe(0);
  });

  it("reads how far the page overflows", () => {
    expect(parseOverflow('<body data-overflow="37">')).toBe(37);
  });

  // A probe that never ran must not read as "fits".
  it("throws when the probe did not run", () => {
    expect(() => parseOverflow("<body>")).toThrow(/fit probe did not run/);
  });
});

describe("withFitProbe", () => {
  const html = withFitProbe("<html><body><p>x</p></body></html>");

  // Measuring before IBM Plex loads would pass a page that overflows once it does.
  it("waits for web fonts before measuring", () => {
    expect(html).toContain("document.fonts.ready");
  });

  it("puts the probe inside the body", () => {
    expect(html.indexOf("<script>")).toBeGreaterThan(html.indexOf("<p>x</p>"));
    expect(html.indexOf("<script>")).toBeLessThan(html.indexOf("</body>"));
  });
});
