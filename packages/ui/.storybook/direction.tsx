import type { Decorator, Preview } from "@storybook/react-vite";

/** The toolbar's directions and languages (task 135). */
const DIRECTIONS = ["ltr", "rtl"] as const;
const LANGUAGES = ["en", "he"] as const;

const pick = <T extends string>(values: readonly T[], value: unknown): T =>
  values.find((option) => option === value) ?? values[0]!;

export const directionGlobals = {
  globalTypes: {
    direction: {
      description: "Text direction",
      toolbar: {
        title: "Direction",
        icon: "transfer",
        items: [{ value: "ltr", title: "Left to right" }, { value: "rtl", title: "Right to left" }],
        dynamicTitle: true,
      },
    },
    language: {
      description: "Language of the page",
      toolbar: {
        title: "Language",
        icon: "globe",
        items: [{ value: "en", title: "English" }, { value: "he", title: "עברית (Hebrew)" }],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { direction: "ltr", language: "en" },
} satisfies Pick<Preview, "globalTypes" | "initialGlobals">;

/**
 * Renders the story in the toolbar's direction and language. They go on the page's root too,
 * because portals (the Sheet, tooltips) render outside the story.
 */
export const withDirection: Decorator = (Story, { globals }) => {
  const dir = pick(DIRECTIONS, globals.direction);
  const lang = pick(LANGUAGES, globals.language);
  // Set on every story render, so <html> always matches the story on screen. An autodocs page renders several
  // stories at once and they would race on it; autodocs is off today (no `tags: ["autodocs"]`).
  document.documentElement.dir = dir;
  document.documentElement.lang = lang;
  return (
    <div dir={dir} lang={lang}>
      <Story />
    </div>
  );
};
