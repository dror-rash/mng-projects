export type Direction = "ltr" | "rtl";

/**
 * The column step an arrow key takes on the board, the way the user reads it: Down is always the next column and
 * Up the previous one; Right is next left to right, and Left is next right to left (the columns start at the right).
 */
export function columnStep(code: string, dir: Direction): -1 | 0 | 1 {
  const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
  const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
  if (code === forward || code === "ArrowDown") return 1;
  if (code === back || code === "ArrowUp") return -1;
  return 0;
}

/** The reading direction at `node`: its closest `dir="ltr"`/`"rtl"` ancestor, else the document's. */
export function directionAt(node: EventTarget | null): Direction {
  const element = node instanceof Element ? node : null;
  const dir = element?.closest('[dir="rtl" i], [dir="ltr" i]')?.getAttribute("dir") ?? document.documentElement.dir;
  return dir.toLowerCase() === "rtl" ? "rtl" : "ltr";
}
