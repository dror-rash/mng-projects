// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withDirection } from "./direction";
import preview from "./preview";

/** The Storybook direction and language toolbar (task 135). */
type Context = Parameters<typeof withDirection>[1];

const Story = () => <p>story</p>;
const render = (globals: Record<string, string>) =>
  renderToStaticMarkup(<>{withDirection(Story, { globals } as unknown as Context)}</>);

describe("withDirection", () => {
  let root: { dir: string; lang: string };

  beforeEach(() => {
    root = { dir: "", lang: "" };
    vi.stubGlobal("document", { documentElement: root });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("wraps the story in a right-to-left Hebrew root when the toolbar says so", () => {
    expect(render({ direction: "rtl", language: "he" })).toBe('<div dir="rtl" lang="he"><p>story</p></div>');
  });

  it("sets the direction and language on the page too, for portals such as the Sheet", () => {
    render({ direction: "rtl", language: "he" });
    expect(root).toEqual({ dir: "rtl", lang: "he" });
  });

  it("defaults to left-to-right English", () => {
    expect(render({})).toBe('<div dir="ltr" lang="en"><p>story</p></div>');
    expect(root).toEqual({ dir: "ltr", lang: "en" });
  });

  it("ignores values that are not on the toolbar", () => {
    expect(render({ direction: "up", language: "xx" })).toBe('<div dir="ltr" lang="en"><p>story</p></div>');
  });
});

describe("the Storybook preview", () => {
  it("has a direction and a language in the toolbar", () => {
    const items = (name: string) =>
      (preview.globalTypes?.[name]?.toolbar?.items as { value: string }[] | undefined)?.map((item) => item.value);
    expect(items("direction")).toEqual(["ltr", "rtl"]);
    expect(items("language")).toEqual(["en", "he"]);
    expect(preview.initialGlobals).toMatchObject({ direction: "ltr", language: "en" });
  });

  it("applies the direction to every story", () => {
    expect(preview.decorators).toEqual(expect.arrayContaining([withDirection]));
  });
});
