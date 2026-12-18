import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ConfirmByName } from "./confirm-by-name";

// The caller's text, in the page's language.
const text = { label: "Type the name to confirm", hint: <>Type <strong>Acme Team</strong> to confirm. This can&apos;t be undone.</> };

describe("ConfirmByName", () => {
  it("asks for the exact name in a labelled field", () => {
    render(<ConfirmByName action="Delete workspace" {...text} />);
    expect(screen.getByLabelText("Type the name to confirm")).toHaveAttribute("name", "confirmName");
    expect(screen.getByText("Acme Team")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete workspace" })).toBeEnabled();
  });

  it("shows an error tied to the field", () => {
    render(<ConfirmByName action="Delete workspace" {...text} error="Type the workspace name exactly to delete it" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Type the workspace name exactly to delete it");
    expect(screen.getByLabelText("Type the name to confirm")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Type the name to confirm")).toHaveAccessibleDescription(/Type the workspace name exactly/);
  });

  it("asks in the language it is given", () => {
    render(<ConfirmByName action="מחיקה" label="יש להקליד את השם לאישור" hint={<>יש להקליד <strong>Acme Team</strong></>} />);
    expect(screen.getByLabelText("יש להקליד את השם לאישור")).toHaveAccessibleDescription("יש להקליד Acme Team");
  });

  it("disables the button while pending", () => {
    render(<ConfirmByName action="Delete workspace" {...text} pending />);
    expect(screen.getByRole("button", { name: "Delete workspace" })).toBeDisabled();
  });
});
