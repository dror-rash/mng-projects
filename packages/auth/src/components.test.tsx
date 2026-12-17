import { isValidElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { SignOutButton } from "./components";

// The button's text comes from the zone's catalogue (task 097): the package has none of its own.
describe("SignOutButton", () => {
  it("shows the label it is given", () => {
    const button = SignOutButton({ label: "התנתקות" }) as ReactElement<{ children: unknown }>;

    expect(isValidElement(button)).toBe(true);
    expect(button.props.children).toBe("התנתקות");
  });
});
