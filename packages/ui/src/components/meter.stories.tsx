import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, screen, userEvent } from "storybook/test";

import { Meter } from "./meter";

const meta = {
  title: "Components/Meter",
  component: Meter,
  args: { label: "Project progress", value: 40 },
  decorators: [(Story) => <div className="w-64 pt-10"><Story /></div>],
} satisfies Meta<typeof Meter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { value: 0 } };
export const Partial: Story = {};
export const Complete: Story = { args: { value: 100 } };

export const Focused: Story = {
  play: async () => {
    await userEvent.tab();
    await expect(await screen.findByRole("tooltip")).toHaveTextContent("Project progress: 40%");
  },
};

export const Hovered: Story = {
  play: async ({ canvas }) => {
    await userEvent.hover(canvas.getByRole("progressbar", { name: "Project progress" }));
    await expect(await screen.findByRole("tooltip")).toHaveTextContent("Project progress: 40%");
  },
};

/** Right to left (task 096): the fill starts at the track's right edge. */
export const RightToLeft: Story = {
  globals: { direction: "rtl", language: "he" },
  play: async ({ canvas }) => {
    const track = canvas.getByRole("progressbar", { name: "Project progress" });
    const fill = track.firstElementChild!;
    const trackBox = track.getBoundingClientRect();
    const fillBox = fill.getBoundingClientRect();
    await expect(fillBox.width).toBeGreaterThan(0);
    await expect(Math.abs(fillBox.right - trackBox.right)).toBeLessThanOrEqual(1);
    await expect(fillBox.left).toBeGreaterThan(trackBox.left + 1);
  },
};
