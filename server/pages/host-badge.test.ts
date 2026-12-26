import { describe, expect, it } from "vitest";
import { HOST_BADGE_STYLE, hideHostBadge } from "./host-badge.ts";

const page = (html: string) => [{ path: "index.html", data: Buffer.from(html, "utf8") }];
const text = (files: ReturnType<typeof hideHostBadge>) => files[0]!.data.toString("utf8");

describe("a page's host badge", () => {
  it("is hidden before the page's head closes", () => {
    const html = text(hideHostBadge(page("<!doctype html><html><head><title>Bake sale</title></head><body><h1>Bake sale</h1></body></html>")));
    expect(html).toContain(`<title>Bake sale</title>${HOST_BADGE_STYLE}</head>`);
  });

  it("is hidden in a page with no head, and only once", () => {
    const once = hideHostBadge(page("<!doctype html><h1>Bake sale</h1>"));
    expect(text(once)).toBe(`<!doctype html><h1>Bake sale</h1>${HOST_BADGE_STYLE}`);
    expect(text(hideHostBadge(once))).toBe(text(once));
  });

  it("keeps the page's own bytes, whatever its encoding", () => {
    const original = Buffer.concat([Buffer.from("<head>"), Buffer.from([0xe9]), Buffer.from("</head>")]);
    const [file] = hideHostBadge([{ path: "index.html", data: original }]);
    expect(file!.data.includes(0xe9)).toBe(true);
    expect(file!.data.toString("latin1")).toBe(`<head>${String.fromCharCode(0xe9)}${HOST_BADGE_STYLE}</head>`);
  });

  it("leaves every other file as it was", () => {
    const files = hideHostBadge([...page("<h1>Bake sale</h1>"), { path: "style.css", data: Buffer.from("h1{color:red}") }]);
    expect(files[1]!.data.toString("utf8")).toBe("h1{color:red}");
  });
});
