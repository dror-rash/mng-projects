import js from "@eslint/js";
import tseslint from "typescript-eslint";

const zones = {
  group: ["@repo/shell", "@repo/shell/*", "@repo/example-zone", "@repo/example-zone/*"],
  message: "Zones must not import other zones. Use packages/*.",
};
const maintenance = {
  group: ["@repo/db/maintenance"],
  message: "App code uses getDb() inside withAccess. The maintenance connection bypasses row-level security: seeds, e2e fixtures and DB tests only.",
};

/**
 * The `no-restricted-imports` rule. Seeds and fixtures (dashboard `scripts/**`, `e2e`) pass
 * `{ allowMaintenance: true }` in their own eslint.config.mjs.
 */
export function restrictedImports({ allowMaintenance = false } = {}) {
  return { "no-restricted-imports": ["error", { patterns: allowMaintenance ? [zones] : [zones, maintenance] }] };
}

/**
 * A physical Tailwind utility (task 135, ADR-0011): one class with its variants removed,
 * e.g. `ml-2`, `-mr-1`, `text-right`, `rounded-tl-md`. `rounded-lg` and `border-lime-500` don't match.
 */
export const PHYSICAL_CLASS =
  /^!?-?(?:(?:scroll-[mp][lr]|m[lr]|p[lr]|left|right)-|(?:text|float)-(?:left|right)(?![\w-])|(?:border|rounded)-[lr](?![\w])|rounded-[tb][lr](?![\w]))/;

/** The logical form of each physical prefix, longest first. */
const LOGICAL = [
  ["scroll-ml-", "scroll-ms-"], ["scroll-mr-", "scroll-me-"], ["scroll-pl-", "scroll-ps-"], ["scroll-pr-", "scroll-pe-"],
  ["ml-", "ms-"], ["mr-", "me-"], ["pl-", "ps-"], ["pr-", "pe-"], ["left-", "start-"], ["right-", "end-"],
  ["text-left", "text-start"], ["text-right", "text-end"], ["float-left", "float-start"], ["float-right", "float-end"],
  ["border-l", "border-s"], ["border-r", "border-e"], ["rounded-tl", "rounded-ss"], ["rounded-tr", "rounded-se"],
  ["rounded-bl", "rounded-es"], ["rounded-br", "rounded-ee"], ["rounded-l", "rounded-s"], ["rounded-r", "rounded-e"],
];

/** Calls whose string arguments are class strings. */
const CLASS_FUNCTIONS = new Set(["cn", "cva", "clsx", "twMerge"]);

/** The class's logical form, or undefined when it is not physical (or sits after `rtl:` / `ltr:`). */
function logicalForm(token) {
  const parts = token.split(":");
  const utility = parts.pop() ?? "";
  if (parts.some((variant) => variant === "rtl" || variant === "ltr") || !PHYSICAL_CLASS.test(utility)) return undefined;
  const [, sign, rest] = /^(!?-?)(.*)$/.exec(utility) ?? [];
  const [physical, logical] = LOGICAL.find(([prefix]) => rest.startsWith(prefix)) ?? [rest, rest];
  return [...parts, `${sign}${logical}${rest.slice(physical.length)}`].join(":");
}

/** `left-1/2` / `right-1/2` usually centre something, where `start-1/2` alone is wrong in right-to-left pages. */
const CENTERING = /^!?-?(?:left|right)-1\/2$/;

const isClassCall = (node) =>
  node.type === "CallExpression" && node.callee.type === "Identifier" && CLASS_FUNCTIONS.has(node.callee.name);

/**
 * True when a string literal is a class string: inside a `className` attribute or a cn/cva/clsx/twMerge call.
 * A property key is a class only in cn/clsx/twMerge object syntax (`cn({ "ms-2": on })`); cva's variant names are not.
 */
function isClassString(node, sourceCode) {
  const ancestors = sourceCode.getAncestors(node);
  if (node.parent?.type === "Property" && node.parent.key === node && !node.parent.computed) {
    const call = ancestors.findLast((ancestor) => ancestor.type === "CallExpression");
    return Boolean(call && isClassCall(call) && call.callee.name !== "cva");
  }
  return ancestors.some((ancestor) =>
    (ancestor.type === "JSXAttribute" && ancestor.name.name === "className") || isClassCall(ancestor));
}

/**
 * `repo/logical-css` (task 135): class strings use logical utilities only (`ms-`, `pe-`, `start-`, `text-end`,
 * `border-s`, `rounded-e`, …), so layouts mirror in Hebrew. A physical class is allowed after `rtl:` or `ltr:`,
 * for the rare case that needs one side in each direction.
 * It sees string and template literals in `className` attributes and in cn/cva/clsx/twMerge calls only. It does
 * not see class strings hoisted into constants, `className:` in objects or story args, or other `*ClassName`
 * props; reviewers check those. Storybook's direction toolbar (`packages/ui/.storybook/direction.tsx`) shows
 * every story right-to-left.
 */
const logicalCss = {
  meta: {
    type: "problem",
    docs: { description: "Class strings use logical Tailwind utilities only, so layouts mirror in right-to-left pages" },
    messages: {
      physical: '"{{physical}}" is a physical class; use "{{logical}}" so it mirrors in right-to-left pages (logical CSS only, ADR-0011). A physical class is allowed after rtl: or ltr:.',
      centering: '"{{physical}}" is a physical class; for centering use "inset-x-0 mx-auto" or an ltr:/rtl: pair (ltr:left-1/2 rtl:right-1/2), since "{{logical}}" alone puts it off-centre in right-to-left pages (logical CSS only, ADR-0011).',
    },
    schema: [],
  },
  create(context) {
    const check = (node, text) => {
      if (typeof text !== "string" || !isClassString(node, context.sourceCode)) return;
      for (const token of text.split(/\s+/)) {
        const logical = token && logicalForm(token);
        if (!logical) continue;
        const messageId = CENTERING.test(token.split(":").at(-1) ?? "") ? "centering" : "physical";
        context.report({ node, messageId, data: { physical: token, logical } });
      }
    };
    return {
      Literal: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.cooked),
    };
  },
};

/** A letter in any script: text a person reads. Punctuation, digits and spaces alone are not screen text. */
const LETTER = /\p{L}/u;

/** Text that is the same in every language: the brand, its one-letter mark, and byte units (Latin by ADR-0011). */
export const LITERAL_TEXT_ALLOWED = new Set(["Waypoint", "W", "B", "KB", "MB", "GB"]);

/** Attributes a person reads or a screen reader speaks. */
const TEXT_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt"]);

const isScreenText = (text) => {
  const trimmed = text.trim();
  return LETTER.test(trimmed) && !LITERAL_TEXT_ALLOWED.has(trimmed);
};

/** The string of a literal or a template literal without expressions, else undefined. */
function staticString(node) {
  if (!node) return undefined;
  if (node.type === "Literal" && typeof node.value === "string") return node.value;
  if (node.type === "TemplateLiteral" && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? "";
  return undefined;
}

/** True when a property sits in the object of `export const metadata = { … }` (Next's page metadata). */
function inMetadata(node, sourceCode) {
  return sourceCode.getAncestors(node).some((ancestor) =>
    ancestor.type === "VariableDeclarator" && ancestor.id.type === "Identifier" && ancestor.id.name === "metadata");
}

/**
 * `repo/no-literal-text` (task 133, ADR-0011): screen text comes from the catalogues (`messages/{en,he}.json`),
 * so every screen shows in Hebrew and English. It refuses text with a letter in it (any script) in JSX, as a
 * string child (`{"Save"}`), in the `aria-label`, `title`, `placeholder` and `alt` attributes, and as the `title`
 * or `description` of `export const metadata`. `LITERAL_TEXT_ALLOWED` holds the few words that are the same in
 * both languages. It does not see text passed through other props or variables; reviewers check those. Tests and
 * stories are not checked (`literalText`'s `ignores`).
 */
const noLiteralText = {
  meta: {
    type: "problem",
    docs: { description: "Screen text comes from the en and he catalogues, never typed into the component" },
    messages: {
      literal: '"{{text}}" is screen text typed into the code; put it in the en and he catalogues (messages/*.json) and show it with t() (ADR-0011, task 133).',
    },
    schema: [],
  },
  create(context) {
    const report = (node, text) => {
      if (!isScreenText(text)) return;
      const shown = text.trim().replace(/\s+/g, " ");
      context.report({ node, messageId: "literal", data: { text: shown.length > 40 ? `${shown.slice(0, 40)}…` : shown } });
    };
    return {
      JSXText: (node) => report(node, node.value),
      JSXExpressionContainer(node) {
        const text = staticString(node.expression);
        if (text === undefined) return;
        const parent = node.parent;
        const isChild = parent?.type === "JSXElement" || parent?.type === "JSXFragment";
        const isTextAttribute = parent?.type === "JSXAttribute" && TEXT_ATTRIBUTES.has(String(parent.name.name));
        if (isChild || isTextAttribute) report(node, text);
      },
      JSXAttribute(node) {
        if (!TEXT_ATTRIBUTES.has(String(node.name.name)) || node.value?.type !== "Literal") return;
        report(node.value, String(node.value.value));
      },
      Property(node) {
        if (node.computed || node.key.type !== "Identifier" || !["title", "description"].includes(node.key.name)) return;
        const text = staticString(node.value);
        if (text !== undefined && inMetadata(node, context.sourceCode)) report(node.value, text);
      },
    };
  },
};

/** The repo's own rules, one plugin object so every config block refers to the same one. */
const repoPlugin = { rules: { "logical-css": logicalCss, "no-literal-text": noLiteralText } };

/**
 * No hard-coded screen text (task 133). The zones and packages that show screens add it to their config:
 * `export default [...config, literalText]` (shell, dashboard, `packages/ui`, `packages/auth`). An error: `pnpm lint` fails.
 */
export const literalText = {
  files: ["**/*.{jsx,tsx}"],
  ignores: ["**/*.test.{ts,tsx}", "**/*.stories.{ts,tsx}", "**/.storybook/**"],
  plugins: { repo: repoPlugin },
  rules: { "repo/no-literal-text": "error" },
};

/** Shared flat config. Apps/packages: `export { default } from "@repo/config/eslint.mjs"` */
export default tseslint.config(
  { ignores: [
    ".next/**",
    "next-env.d.ts", // generated by Next.js
    "storybook-static/**",
    "dist/**",
    ".bddgen/**",
    ".features-gen/**", // generated by playwright-bdd
    "playwright-report/**",
    "test-results/**",
  ], },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  {
    // Zones must not import each other. Share code through packages/*.
    // App code must not use the maintenance connection, which bypasses row-level security (ADR-0006).
    files: ["apps/**/*.{ts,tsx}", "**/*.{ts,tsx}"],
    rules: restrictedImports(),
  },
  {
    // Logical CSS only (task 135): `ms-2`, not `ml-2`, so every layout mirrors in Hebrew.
    files: ["**/*.{js,jsx,mjs,ts,tsx}"],
    plugins: { repo: repoPlugin },
    rules: { "repo/logical-css": "error" },
  },
);
