// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { ErrorPage } from "./error-page";

afterEach(cleanup);

/** The dashboard's error page (`app/error.tsx`, task 133): its text comes from the `errorPage` catalogue namespace. */
describe("ErrorPage", () => {
  it("says something went wrong and offers to try again", async () => {
    const reset = vi.fn();
    render(
      <MessagesProvider locale="en">
        <ErrorPage reset={reset} />
      </MessagesProvider>,
    );

    expect(screen.getByRole("heading", { name: "Something went wrong", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("Please try again. If it keeps happening, reload the page.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it("is in Hebrew on a Hebrew page", () => {
    render(
      <MessagesProvider locale="he">
        <ErrorPage reset={vi.fn()} />
      </MessagesProvider>,
    );

    expect(screen.getByRole("heading", { name: "משהו השתבש", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "לנסות שוב" })).toBeInTheDocument();
  });
});
