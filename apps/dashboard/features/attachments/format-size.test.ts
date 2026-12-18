import { describe, expect, it } from "vitest";

import { formatSize } from "./format-size";

// Byte units stay Latin in both languages, and sizes aren't grouped (task 142), so Hebrew prints the same
// text as English; the page shows it left to right.
describe("formatSize", () => {
  for (const locale of ["en", "he"] as const) {
    describe(locale, () => {
      it("shows bytes under 1 KB", () => {
        expect(formatSize(0, locale)).toBe("0 B");
        expect(formatSize(1023, locale)).toBe("1023 B");
      });

      it("shows whole KB under 1 MB", () => {
        expect(formatSize(1024, locale)).toBe("1 KB");
        expect(formatSize(86_000, locale)).toBe("84 KB");
        expect(formatSize(1024 * 1024 - 1, locale)).toBe("1024 KB");
      });

      it("shows MB with one decimal from 1 MB", () => {
        expect(formatSize(1024 * 1024, locale)).toBe("1.0 MB");
        expect(formatSize(1_240_000, locale)).toBe("1.2 MB");
        expect(formatSize(50 * 1024 * 1024, locale)).toBe("50.0 MB");
      });
    });
  }
});
