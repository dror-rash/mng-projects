import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";

import type { FormState } from "@/features/forms/form-state";
import { MessagesProvider } from "@/features/language/messages-provider";

import { ReadingForm } from "./reading-form";
import { fieldInputName, type ReadingField } from "./reading-values";

const fields: ReadingField[] = [
  { id: "f1", label: "Voltage", type: "number", required: true, unit: "V", options: null },
  { id: "f2", label: "Breaker trips", type: "yes_no", required: false, unit: null, options: null },
  { id: "f3", label: "Cable condition", type: "choice", required: false, unit: null, options: ["Good", "Worn", "Damaged"] },
  { id: "f4", label: "Remarks", type: "text", required: false, unit: null, options: null },
  { id: "f5", label: "Checked on", type: "date", required: false, unit: null, options: null },
];

/**
 * An action that refuses with the message key `error` (and its `errorValues`) on `field`, sending back what was
 * posted (as `invalid()` does).
 */
const refuses =
  (error: string, field?: string, errorValues?: Record<string, string>) =>
  async (_prev: FormState, data: FormData): Promise<FormState> => {
    const values: Record<string, string> = {};
    data.forEach((value, key) => (values[key] = String(value)));
    return { error, ...(errorValues && { errorValues }), ...(field && { field }), values };
  };

const accepts = async (_prev: FormState, _data: FormData): Promise<FormState> => ({});

const meta = {
  title: "Dashboard/ReadingForm",
  component: ReadingForm,
  parameters: { layout: "padded" },
  // The text in the toolbar's language.
  decorators: [(Story, { globals }) => <MessagesProvider locale={globals.language}><Story /></MessagesProvider>],
  args: { projectId: "p1", visitId: "v1", versionId: "ver1", fields, cancelHref: "#", action: accepts },
} satisfies Meta<typeof ReadingForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every field type: Number with its unit, Yes/no, Choice, Text and Date. */
export const EveryType: Story = {};

/** A required field left empty: the error shows on it, and the other values stay. */
export const RequiredMissing: Story = {
  args: { action: refuses("readingForm.errors.required", fieldInputName("f1"), { label: "Voltage" }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByLabelText("Cable condition"), "Worn");
    await userEvent.click(canvas.getByRole("button", { name: "Save reading" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Voltage is required");
    await expect(canvas.getByLabelText("Cable condition")).toHaveValue("Worn");
  },
};

/** The form was archived meanwhile (or the page was tampered with): the message shows above the button. */
export const FormNoLongerOffered: Story = {
  args: { action: refuses("readingForm.errors.chooseForm") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Save reading" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Choose a form from the list");
  },
};
