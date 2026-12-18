import { Linter } from "eslint";
import { describe, expect, it } from "vitest";

import * as shared from "./eslint.mjs";

/** The logical-CSS rule (task 135): physical Tailwind classes are refused in class strings. */
const RULE = "repo/logical-css";

function lint(code: string) {
  const linter = new Linter({ configType: "flat" });
  return linter
    .verify(code, shared.default, { filename: "apps/dashboard/features/example.tsx" })
    .filter((message) => message.ruleId === RULE);
}

const inClassName = (classes: string) => `export const A = () => <div className="${classes}" />;\n`;

describe("the physical-class pattern", () => {
  it.each(["ml-2", "-mr-1", "pl-4", "pr-0", "left-0", "right-2", "-left-1", "scroll-ml-2", "scroll-mr-2",
    "scroll-pl-2", "scroll-pr-4", "text-left", "text-right", "border-l", "border-r-2", "rounded-l", "rounded-r-md", "rounded-tl",
    "rounded-tr-md", "rounded-bl-lg", "rounded-br", "float-left", "float-right"])("matches %s", (utility) => {
    expect(shared.PHYSICAL_CLASS).toBeInstanceOf(RegExp);
    expect(shared.PHYSICAL_CLASS.test(utility)).toBe(true);
  });

  it.each(["ms-2", "me-1", "ps-4", "pe-0", "start-0", "end-2", "text-start", "text-end", "border-s", "rounded-s",
    "rounded-lg", "border-lime-500", "border-ring", "overflow-x-auto", "ring-offset-2", "max-w-prose", "placeholder",
    "html-left", "translate-x-1"])("does not match %s", (utility) => {
    expect(shared.PHYSICAL_CLASS).toBeInstanceOf(RegExp);
    expect(shared.PHYSICAL_CLASS.test(utility)).toBe(false);
  });
});

describe("the logical-css lint rule", () => {
  it.each(["ml-2", "-mr-1", "md:pl-4", "left-0", "text-right", "border-l", "rounded-tr-md", "hover:md:float-left"])(
    "refuses %s in a className",
    (physical) => {
      const messages = lint(inClassName(`flex ${physical} gap-2`));
      expect(messages).toHaveLength(1);
    },
  );

  it("names the logical form in its message", () => {
    const [message] = lint(inClassName("ml-2 text-right md:rounded-tl-md"));
    expect(message?.message).toContain('"ms-2"');
    expect(lint(inClassName("text-right")).at(0)?.message).toContain('"text-end"');
    expect(lint(inClassName("md:rounded-tl-md")).at(0)?.message).toContain('"md:rounded-ss-md"');
  });

  it("names scroll-ps and scroll-pe for scroll padding", () => {
    expect(lint(inClassName("scroll-pl-2")).at(0)?.message).toContain('"scroll-ps-2"');
    expect(lint(inClassName("scroll-pr-4")).at(0)?.message).toContain('"scroll-pe-4"');
  });

  it("points centering with left-1/2 or right-1/2 to inset-x-0 mx-auto or an ltr:/rtl: pair", () => {
    for (const centering of ["left-1/2", "-right-1/2"]) {
      const message = lint(inClassName(centering)).at(0)?.message;
      expect(message).toContain("inset-x-0 mx-auto");
      expect(message).toContain("ltr:/rtl: pair");
    }
  });

  it("refuses one message per physical class", () => {
    expect(lint(inClassName("ml-2 text-right md:rounded-tl-md"))).toHaveLength(3);
  });

  it.each(["ms-2", "start-0", "text-start", "rtl:ml-2", "ltr:left-0", "md:rtl:-scale-x-100", "overflow-x-auto",
    "ring-offset-2", "rounded-lg", "max-w-prose"])("allows %s", (logical) => {
    expect(lint(inClassName(`flex ${logical}`))).toEqual([]);
  });

  it("refuses physical classes in cn() arguments, including conditional ones", () => {
    const code = `import { cn } from "@repo/ui/lib/utils";\nexport const A = ({ on }: { on: boolean }) => <div className={cn("ml-2", on && "pr-1")} />;\n`;
    expect(lint(code)).toHaveLength(2);
  });

  it("refuses physical classes in cn() and clsx() object keys, where the key is the class", () => {
    const code = `import { cn } from "@repo/ui/lib/utils";\nexport const A = ({ on }: { on: boolean }) => <div className={cn({ "ml-2": on, "ms-1": !on })} />;\n`;
    expect(lint(code)).toHaveLength(1);
  });

  it("refuses physical classes in a template literal className", () => {
    const code = "export const A = ({ w }: { w: string }) => <div className={`text-left ${w} pl-2`} />;\n";
    expect(lint(code)).toHaveLength(2);
  });

  it("refuses physical classes in cva() bases and variants", () => {
    const code = `import { cva } from "class-variance-authority";\nexport const v = cva("ml-1", { variants: { side: { start: "rounded-l", end: "rounded-e" } } });\n`;
    expect(lint(code)).toHaveLength(2);
  });

  it("leaves strings that are not class strings alone", () => {
    const code = `export const label = "left-0";\nexport const A = () => <div title="ml-2" className="ms-2" />;\n`;
    expect(lint(code)).toEqual([]);
  });
});

/** The no-literal-text rule (task 133): screen text comes from the catalogues, never typed into JSX. */
describe("the no-literal-text lint rule", () => {
  const TEXT_RULE = "repo/no-literal-text";

  function lintText(code: string, filename = "apps/dashboard/features/example.tsx") {
    const linter = new Linter({ configType: "flat" });
    return linter
      .verify(code, [...shared.default, shared.literalText], { filename })
      .filter((message) => message.ruleId === TEXT_RULE);
  }

  it("refuses English text in JSX", () => {
    expect(lintText("export const A = () => <p>Something went wrong</p>;\n")).toHaveLength(1);
  });

  it("refuses Hebrew text in JSX too: both languages come from the catalogues", () => {
    expect(lintText("export const A = () => <p>משהו השתבש</p>;\n")).toHaveLength(1);
  });

  it("refuses a string literal as a JSX child", () => {
    expect(lintText(`export const A = () => <p>{"Try again"}</p>;\n`)).toHaveLength(1);
    expect(lintText("export const A = () => <p>{`Try again`}</p>;\n")).toHaveLength(1);
  });

  it.each(["aria-label", "title", "placeholder", "alt"])("refuses English text in the %s attribute", (attribute) => {
    expect(lintText(`export const A = () => <input ${attribute}="Search projects" />;\n`)).toHaveLength(1);
    expect(lintText(`export const A = () => <input ${attribute}={"Search projects"} />;\n`)).toHaveLength(1);
  });

  it("refuses a literal title in the page metadata", () => {
    expect(lintText(`export const metadata = { title: "Waypoint Dashboard" };\n`, "apps/dashboard/app/layout.tsx")).toHaveLength(1);
  });

  it("names the catalogue in its message", () => {
    expect(lintText("export const A = () => <p>Hello</p>;\n").at(0)?.message).toContain("catalogue");
  });

  it("allows translated text, punctuation, numbers and whitespace", () => {
    const code = `export const A = ({ t }: { t: (k: string) => string }) => (
  <p aria-label={t("label")} title={t("title")}>
    {t("heading")} · {3} – / ( ) 12
  </p>
);\n`;
    expect(lintText(code)).toEqual([]);
  });

  it("allows the brand name, the brand mark and byte units", () => {
    const code = `export const A = () => <span aria-hidden="true">W<b>Waypoint</b><bdi dir="ltr">KB</bdi><i>MB</i><i>GB</i><i>B</i></span>;\n`;
    expect(lintText(code)).toEqual([]);
  });

  it("leaves other attributes and plain strings alone", () => {
    const code = `export const label = "Search";\nexport const A = () => <input type="search" name="q" className="ms-2" data-state="open" />;\n`;
    expect(lintText(code)).toEqual([]);
  });

  it.each(["apps/dashboard/features/example.test.tsx", "packages/ui/src/components/button.stories.tsx"])(
    "does not check %s",
    (filename) => {
      expect(lintText("export const A = () => <p>Hello</p>;\n", filename)).toEqual([]);
    },
  );
});
