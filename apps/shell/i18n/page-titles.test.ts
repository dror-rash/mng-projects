import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Every page has its own tab title in the page's language (task 133, owner 2026-12-18): each `page.tsx` under `app`
 * exports `generateMetadata`, which reads the title from the catalogue. A page that only redirects is listed here.
 */
const APP = path.resolve(__dirname, "../app");
const NO_TITLE: Record<string, string> = { "page.tsx": "only redirects: signed in to the dashboard, else to the login page" };

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return pages(full);
    return entry.name === "page.tsx" ? [path.relative(APP, full)] : [];
  });
}

describe("page titles", () => {
  it("finds the pages", () => {
    expect(pages(APP).length).toBeGreaterThan(0);
  });

  it.each(pages(APP).filter((page) => !(page in NO_TITLE)))("%s has its own title", (page) => {
    const source = readFileSync(path.join(APP, page), "utf8");
    expect(source).toMatch(/export async function generateMetadata\(/);
    expect(source).toMatch(/getTranslations\("meta|pageTitle\(|recordTitle\(/);
  });
});
