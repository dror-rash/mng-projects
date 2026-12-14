import type { Preview } from "@storybook/react-vite";

import { directionGlobals, withDirection } from "./direction";

import "../src/styles.css";

const preview: Preview = {
  parameters: {
    a11y: { test: "error" },
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
  },
  // Direction and language in the toolbar (task 135): switch any story to right-to-left Hebrew.
  ...directionGlobals,
  decorators: [withDirection],
};

export default preview;
