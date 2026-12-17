import type { Meta, StoryObj } from "@storybook/react-vite";

import { MessagesProvider } from "@/features/language/messages-provider";

import { PartOfField } from "./part-of-field";

const choices = [
  { id: "acme", name: "Acme Ltd" },
  { id: "globex", name: "Globex" },
];

const meta = {
  title: "Dashboard/PartOfField",
  component: PartOfField,
  parameters: { layout: "padded" },
  // The field's text in the toolbar's language.
  decorators: [(Story, { globals }) => <MessagesProvider locale={globals.language}><Story /></MessagesProvider>],
  args: { name: "Acme Retail", choices, locked: false, chosen: "" },
} satisfies Meta<typeof PartOfField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoParent: Story = {};
export const PartOfACompany: Story = { args: { chosen: "acme" } };
export const NoChoices: Story = { args: { choices: [] } };
export const HasSubCompanies: Story = { args: { name: "Acme Ltd", choices: [], locked: true } };
export const NotAChoice: Story = { args: { error: "Choose a company from the list" } };
