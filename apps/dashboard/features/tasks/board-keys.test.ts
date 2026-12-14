import { describe, expect, it } from "vitest";

import { columnStep } from "./board-keys";

describe("columnStep", () => {
  it("moves to the next column with ArrowRight and ArrowDown, left to right", () => {
    expect(columnStep("ArrowRight", "ltr")).toBe(1);
    expect(columnStep("ArrowDown", "ltr")).toBe(1);
  });

  it("moves to the previous column with ArrowLeft and ArrowUp, left to right", () => {
    expect(columnStep("ArrowLeft", "ltr")).toBe(-1);
    expect(columnStep("ArrowUp", "ltr")).toBe(-1);
  });

  it("swaps the side arrows right to left: ArrowLeft is next, ArrowRight is previous", () => {
    expect(columnStep("ArrowLeft", "rtl")).toBe(1);
    expect(columnStep("ArrowRight", "rtl")).toBe(-1);
  });

  it("keeps ArrowDown next and ArrowUp previous right to left", () => {
    expect(columnStep("ArrowDown", "rtl")).toBe(1);
    expect(columnStep("ArrowUp", "rtl")).toBe(-1);
  });

  it("ignores other keys", () => {
    expect(columnStep("Space", "ltr")).toBe(0);
    expect(columnStep("KeyA", "rtl")).toBe(0);
  });
});
