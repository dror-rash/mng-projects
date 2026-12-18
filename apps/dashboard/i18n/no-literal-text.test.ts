import path from "node:path";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

/** The dashboard's own lint config (task 133): `pnpm lint` fails on screen text typed into a component. */
const eslint = new ESLint({ cwd: path.resolve(__dirname, "..") });

async function lint(code: string, file = "features/example/example-card.tsx") {
  const [result] = await eslint.lintText(code, { filePath: path.resolve(__dirname, "..", file) });
  return result!.messages.filter((message) => message.ruleId === "repo/no-literal-text");
}

describe("no screen text typed into the dashboard", () => {
  it("fails lint on a new English string in a component", async () => {
    const messages = await lint("export function ExampleCard() {\n  return <p>Nothing here yet</p>;\n}\n");
    expect(messages).toHaveLength(1);
    expect(messages[0]?.severity).toBe(2);
  });

  it("passes text from the catalogue", async () => {
    const code = `import { useTranslations } from "next-intl";\n\nexport function ExampleCard() {\n  const t = useTranslations("example");\n  return <p title={t("title")}>{t("empty")}</p>;\n}\n`;
    expect(await lint(code)).toEqual([]);
  });
});
