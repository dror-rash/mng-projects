// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { MessagesProvider } from "@/features/language/messages-provider";

import { type BoardTask, TaskBoard } from "./task-board";

// The board's text is in English here, whatever language its dates are in.
const English = ({ children }: { children: React.ReactNode }) => <MessagesProvider locale="en">{children}</MessagesProvider>;

const task = (overrides: Partial<BoardTask> = {}): BoardTask => ({
  id: "task-1",
  title: "Write homepage copy",
  status: "todo",
  priority: "medium",
  dueDate: null,
  assigneeName: null,
  customerName: null,
  ...overrides,
});

// jsdom has no layout. Lay the columns out side by side (300px apart) and give everything
// inside a column its column's box, so drag collision detection has something to measure.
// Right to left, the first column (To do) is the rightmost, the way the grid lays them out in RTL.
function layOutColumns(dir: "ltr" | "rtl" = "ltr") {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("section");
    const columns = [...document.querySelectorAll("section")];
    const index = Math.max(column ? columns.indexOf(column) : -1, 0);
    const left = (dir === "rtl" ? columns.length - 1 - index : index) * 300;
    return { x: left, y: 0, left, top: 0, right: left + 280, bottom: 600, width: 280, height: 600, toJSON: () => ({}) } as DOMRect;
  });
}

function column(name: string) {
  return within(screen.getByRole("region", { name: new RegExp(`^${name}`) }));
}

function renderBoard(tasks: BoardTask[], moveAction: (formData: FormData) => Promise<void> = vi.fn(async () => {})) {
  return render(
    <TaskBoard projectId="project-1" tasks={tasks} today="2026-10-30" locale="en" moveAction={moveAction} deleteAction={vi.fn(async () => {})} />,
    { wrapper: English },
  );
}

/** Picks the card up with the keyboard, presses `key` once, and drops it. */
async function dragWithKey(title: string, key: "ArrowRight" | "ArrowLeft") {
  const user = userEvent.setup();
  screen.getByRole("button", { name: `Drag ${title}` }).focus();
  await user.keyboard(" ");
  await user.keyboard(`{${key}}`);
  await user.keyboard(" ");
}

/** Picks the card up with the keyboard, moves it one column right, and drops it. */
async function dragOneColumnRight(title: string) {
  await dragWithKey(title, "ArrowRight");
}

/** The board on a right-to-left page, as the app renders it in Hebrew: `dir` on <html>. */
function renderBoardRightToLeft(tasks: BoardTask[], moveAction: (formData: FormData) => Promise<void>) {
  document.documentElement.dir = "rtl";
  layOutColumns("rtl");
  return render(
    <TaskBoard projectId="project-1" tasks={tasks} today="2026-10-30" locale="he" moveAction={moveAction} deleteAction={vi.fn(async () => {})} />,
    { wrapper: English },
  );
}

describe("TaskBoard", () => {
  beforeEach(() => layOutColumns());
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.documentElement.removeAttribute("dir");
  });

  it("shows a column per status with its tasks and their move buttons", () => {
    renderBoard([task(), task({ id: "task-2", title: "Ship it", status: "done" })]);

    expect(column("To do").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
    expect(column("In progress").getByText("No tasks")).toBeInTheDocument();
    expect(column("Done").getByRole("link", { name: "Ship it" })).toBeInTheDocument();
    expect(column("To do").getByRole("button", { name: "Move to In progress" })).toBeInTheDocument();
    expect(column("To do").queryByRole("button", { name: "Move to To do" })).not.toBeInTheDocument();
  });

  it("moves a dropped card right away, saves the new status, and announces the move", async () => {
    const saved: FormData[] = [];
    let finishSave!: () => void;
    // The card shows where it was dropped while the save is in flight.
    const moveAction = vi.fn((formData: FormData) => {
      saved.push(formData);
      return new Promise<void>((resolve) => (finishSave = resolve));
    });
    renderBoard([task()], moveAction);

    await dragOneColumnRight("Write homepage copy");

    expect(column("In progress").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
    expect(column("To do").queryByRole("link", { name: "Write homepage copy" })).not.toBeInTheDocument();
    expect(saved).toHaveLength(1);
    expect(Object.fromEntries(saved[0]!)).toEqual({ projectId: "project-1", taskId: "task-1", status: "in_progress" });
    expect(screen.getByRole("status")).toHaveTextContent("Moved Write homepage copy to In progress.");
    // Settle the save: React entangles pending transitions, so an open one would hold up later tests.
    await act(async () => finishSave());
  });

  it("puts the card back and says so when the save fails", async () => {
    let fail!: () => void;
    const moveAction = vi.fn(() => new Promise<void>((_, reject) => (fail = () => reject(new Error("Task not found")))));
    renderBoard([task()], moveAction);

    await dragOneColumnRight("Write homepage copy");
    expect(column("In progress").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
    await act(async () => fail());

    // The optimistic move ends when the transition settles, a moment after the save fails.
    expect(await column("To do").findByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't move Write homepage copy. It is back in To do.");
  });

  it("does nothing when a card is dropped on its own column", async () => {
    const moveAction = vi.fn(async () => {});
    renderBoard([task()], moveAction);
    const user = userEvent.setup();

    screen.getByRole("button", { name: "Drag Write homepage copy" }).focus();
    await user.keyboard(" ");
    await user.keyboard(" ");

    expect(moveAction).not.toHaveBeenCalled();
    expect(column("To do").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
  });

  it("speaks the page's language: Hebrew columns, priority and Move to buttons", () => {
    render(
      <MessagesProvider locale="he">
        <TaskBoard
          projectId="project-1"
          tasks={[task({ priority: "high" })]}
          today="2026-10-30"
          locale="he"
          moveAction={vi.fn(async () => {})}
        />
      </MessagesProvider>,
    );

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.firstChild?.textContent)).toEqual(["לביצוע", "בתהליך", "הושלם"]);
    expect(screen.getByText("עדיפות גבוהה")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "העברה ל־בתהליך" })).toBeInTheDocument();
  });

  it("shows the tasks without move, delete or drag controls when read-only", () => {
    render(
      <TaskBoard
        projectId="project-1"
        tasks={[task()]}
        today="2026-10-30"
        locale="en"
        moveAction={vi.fn(async () => {})}
        deleteAction={vi.fn(async () => {})}
        readOnly
      />,
      { wrapper: English },
    );

    expect(column("To do").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  describe("arrow keys follow the reading direction", () => {
    /** A save that stays in flight until the test ends, so the card shows where it was dropped (optimistic move). */
    function pendingSave() {
      const saved: FormData[] = [];
      let resolve: () => void = () => {};
      const moveAction = vi.fn((formData: FormData) => {
        saved.push(formData);
        return new Promise<void>((done) => (resolve = done));
      });
      // Settle the save when the test ends, passed or failed: React entangles pending transitions, so an open one
      // would hold up later tests.
      onTestFinished(() => act(async () => resolve()));
      return { saved, moveAction };
    }

    it("moves a card back a column with ArrowLeft, left to right", async () => {
      const save = pendingSave();
      renderBoard([task({ status: "in_progress" })], save.moveAction);

      await dragWithKey("Write homepage copy", "ArrowLeft");

      expect(column("To do").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
      expect(save.saved).toHaveLength(1);
      expect(save.saved[0]!.get("status")).toBe("todo");
    });

    it("moves a card to the next column with ArrowLeft, right to left", async () => {
      const save = pendingSave();
      renderBoardRightToLeft([task()], save.moveAction);

      await dragWithKey("Write homepage copy", "ArrowLeft");

      expect(column("In progress").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
      expect(save.saved).toHaveLength(1);
      expect(save.saved[0]!.get("status")).toBe("in_progress");
    });

    it("moves a card back a column with ArrowRight, right to left", async () => {
      const save = pendingSave();
      renderBoardRightToLeft([task({ status: "in_progress" })], save.moveAction);

      await dragWithKey("Write homepage copy", "ArrowRight");

      expect(column("To do").getByRole("link", { name: "Write homepage copy" })).toBeInTheDocument();
      expect(save.saved).toHaveLength(1);
      expect(save.saved[0]!.get("status")).toBe("todo");
    });
  });
});
