// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

// The server action is the form's boundary here; these tests are about what the form posts.
vi.mock("./actions", () => ({ updateTaskAction: vi.fn() }));

import { MessagesProvider } from "@/features/language/messages-provider";

import { updateTaskAction } from "./actions";
import { EditTaskForm } from "./edit-task-form";

const English = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="en">{children}</MessagesProvider>;
const Hebrew = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="he">{children}</MessagesProvider>;

const task = (organizationId: string | null) => ({
  id: "task-1",
  title: "Copy",
  description: null,
  organizationId,
  priority: "medium",
  dueDate: null,
  assigneeId: null,
});
const customers = [{ id: "acme", name: "Acme Ltd" }];
const members = [{ userId: "ann", name: "Ann" }];

function posted() {
  return new FormData(screen.getByRole("button", { name: "Save changes" }).closest("form")!);
}

afterEach(cleanup);

describe("EditTaskForm", () => {
  it("posts the chosen customer", () => {
    render(<EditTaskForm projectId="p" task={task("acme")} customers={customers} members={[]} />, { wrapper: English });

    expect(posted().get("customerId")).toBe("acme");
  });

  it("posts an empty customer when No customer is chosen", () => {
    render(<EditTaskForm projectId="p" task={task(null)} customers={customers} members={[]} />, { wrapper: English });

    expect(posted().get("customerId")).toBe("");
  });

  it("doesn't post the customer when the current one isn't among my choices, so it is kept", () => {
    render(<EditTaskForm projectId="p" task={task("initech")} customers={customers} members={[]} />, { wrapper: English });

    expect(screen.getByLabelText("Customer")).toHaveProperty("value", "");
    expect(posted().has("customerId")).toBe(false);
  });

  it("doesn't post the customer when it is hidden from me, without being given its id", () => {
    render(<EditTaskForm projectId="p" task={{ ...task(null), customerHidden: true }} customers={customers} members={[]} />, { wrapper: English });

    expect(screen.getByLabelText("Customer")).toHaveProperty("value", "");
    expect(posted().has("customerId")).toBe(false);
  });

  it("posts a customer chosen in place of one I can't see", async () => {
    render(<EditTaskForm projectId="p" task={task("initech")} customers={customers} members={[]} />, { wrapper: English });

    await userEvent.selectOptions(screen.getByLabelText("Customer"), "Acme Ltd");

    expect(posted().get("customerId")).toBe("acme");
  });

  it("keeps the task's customer after a refused save of one that isn't among my choices (a tampered form)", async () => {
    vi.mocked(updateTaskAction).mockResolvedValueOnce({
      error: "taskForm.errors.customerNotYours",
      field: "customerId",
      values: { title: "Copy", customerId: "someone-elses" },
    });
    render(<EditTaskForm projectId="p" task={task("acme")} customers={customers} members={[]} />, { wrapper: English });

    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Choose one of your customers")).toBeTruthy();
    expect(screen.getByLabelText("Customer")).toHaveProperty("value", "acme");
  });

  it("shows the action's error and the priorities in Hebrew on a Hebrew page", async () => {
    vi.mocked(updateTaskAction).mockResolvedValueOnce({ error: "taskForm.errors.titleRequired", field: "title", values: { title: " " } });
    render(<EditTaskForm projectId="p" task={task(null)} customers={customers} members={[]} />, { wrapper: Hebrew });

    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(expect.arrayContaining(["גבוהה", "בינונית", "נמוכה"]));
    await userEvent.click(screen.getByRole("button", { name: "שמירת שינויים" }));

    expect(await screen.findByText("יש להזין כותרת למשימה")).toBeTruthy();
  });

  it("posts the chosen assignee", () => {
    render(<EditTaskForm projectId="p" task={{ ...task(null), assigneeId: "ann" }} customers={customers} members={members} />, { wrapper: English });

    expect(posted().get("assigneeId")).toBe("ann");
  });

  it("doesn't post the assignee when they aren't one of the choices (an auditor), so they are kept", () => {
    render(<EditTaskForm projectId="p" task={{ ...task(null), assigneeId: "aud" }} customers={customers} members={members} />, { wrapper: English });

    expect(screen.getByLabelText("Assignee")).toHaveProperty("value", "");
    expect(posted().has("assigneeId")).toBe(false);
  });

  it("doesn't post the assignee when it is hidden from me, without being given their id", () => {
    render(<EditTaskForm projectId="p" task={{ ...task(null), assigneeHidden: true }} customers={customers} members={members} />, { wrapper: English });

    expect(posted().has("assigneeId")).toBe(false);
  });

  it("posts an assignee chosen in place of one who isn't a choice", async () => {
    render(<EditTaskForm projectId="p" task={{ ...task(null), assigneeHidden: true }} customers={customers} members={members} />, { wrapper: English });

    await userEvent.selectOptions(screen.getByLabelText("Assignee"), "Unassigned");

    expect(posted().get("assigneeId")).toBe("");
  });
});
