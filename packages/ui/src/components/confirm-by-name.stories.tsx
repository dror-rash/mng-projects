import type { Meta, StoryObj } from "@storybook/react-vite";

import { ConfirmByName } from "./confirm-by-name";

const meta = {
  title: "Components/ConfirmByName",
  component: ConfirmByName,
  args: {
    action: "Delete workspace",
    label: "Type the name to confirm",
    hint: (
      <>
        Type <strong className="font-semibold text-foreground">Acme Team</strong> to confirm. This can&apos;t be undone.
      </>
    ),
  },
  decorators: [(Story) => <form onSubmit={(e) => e.preventDefault()}><Story /></form>],
} satisfies Meta<typeof ConfirmByName>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WrongName: Story = { args: { error: "Type the workspace name exactly to delete it" } };
export const Pending: Story = { args: { pending: true } };
/** The label, hint and button in the page's language (the caller translates them). */
export const InHebrew: Story = {
  args: {
    action: "מחיקת סביבת העבודה",
    label: "יש להקליד את השם לאישור",
    hint: (
      <>
        יש להקליד <strong className="font-semibold text-foreground">Acme Team</strong> לאישור. אי אפשר לבטל את הפעולה.
      </>
    ),
  },
};
export const LongName: Story = {
  args: {
    hint: (
      <>
        Type <strong className="font-semibold text-foreground">Acme Team — Northern Europe sales and customer success, 2026</strong> to
        confirm. This can&apos;t be undone.
      </>
    ),
  },
};
