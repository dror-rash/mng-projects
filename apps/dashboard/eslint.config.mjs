import config, { literalText, restrictedImports } from "@repo/config/eslint.mjs";

export default [
  ...config,
  // Screen text comes from the catalogues (task 133).
  literalText,
  // Seeds write past row-level security through the maintenance connection.
  { files: ["scripts/**/*.ts"], rules: restrictedImports({ allowMaintenance: true }) },
  // Database tests set up their rows the same way.
  { files: ["features/**/*.db.test.ts"], rules: restrictedImports({ allowMaintenance: true }) },
];
