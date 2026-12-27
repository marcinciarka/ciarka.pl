import { describe, expect, it } from "vitest";
import { showcases } from "../content";
import { SITE_PATHS } from "../lib/crawlerContent";
import { blockLink } from "./Showcases";

const byId = (id: string) => {
  const s = showcases.find((x) => x.id === id);
  if (!s) throw new Error(`no showcase ${id}`);
  return s;
};

describe("blockLink", () => {
  it("prefers the case study", () => {
    expect(blockLink(byId("aurora"))).toEqual({
      label: "Case study",
      href: "/aurora/",
    });
  });

  // The live stream is quiet since the wind-down; the recording shows it working.
  it("points an archived showcase at its recording", () => {
    expect(blockLink(byId("summer-resonance")).href).toBe(
      "/recordings/resonance_web.mp4",
    );
  });

  it("falls back to the live site", () => {
    expect(blockLink(byId("chainvibe")).href).toBe("https://chainvi.be/");
    expect(blockLink(byId("supersmooth")).href).toBe("https://supersmooth.fi/");
    expect(blockLink(byId("optics"))).toEqual({
      label: "Live site",
      href: "/optics/",
    });
  });

  it("only links to site pages the build emits", () => {
    for (const s of showcases) {
      const { href } = blockLink(s);
      if (href.startsWith("/") && !href.startsWith("/recordings/")) {
        expect(SITE_PATHS as readonly string[], s.id).toContain(href);
      }
    }
  });
});
