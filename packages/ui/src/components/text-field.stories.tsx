import type { Meta, StoryObj } from "@storybook/react-vite";

import { TextField } from "./text-field";

const meta = {
  title: "Components/TextField",
  component: TextField,
  args: { id: "email", label: "Email", type: "email", autoComplete: "email" },
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithError: Story = { args: { error: "Enter a valid email address" } };

/** In a Hebrew page: the label and the error start on the right. */
export const RightToLeft: Story = {
  args: { label: "אימייל", error: "יש להזין כתובת אימייל תקינה" },
  decorators: [
    (Story) => (
      <div dir="rtl" lang="he" className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
