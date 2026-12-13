import type * as Db from "@repo/db";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `chooseLanguageAction(locale)` (task 095): the language switch's server action. Signed in, it saves the choice
// (inside `withAccess`) and sets the `locale` cookie; the acceptance scenarios in language.feature cover that.
// What is checked here is the case no scenario reaches (the switch is shown only on signed-in pages): without a
// session it sets only the cookie and touches no database. Stand-ins: the session, the request's cookies and the
// database.

const session = vi.hoisted(() => ({ current: null as { user: { id: string } } | null }));
vi.mock("@repo/auth/server", () => ({ getSession: async () => session.current }));

const cookieJar = vi.hoisted(() => ({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => cookieJar,
  headers: async () => new Headers({ host: "localhost", "accept-language": "en-US" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const database = vi.hoisted(() => ({ withAccess: vi.fn(), getDb: vi.fn(), getMaintenanceDb: vi.fn() }));
vi.mock("@repo/db", async (importOriginal) => ({
  ...(await importOriginal<typeof Db>()),
  withAccess: database.withAccess,
  getDb: database.getDb,
}));
vi.mock("@repo/db/maintenance", () => ({ getMaintenanceDb: database.getMaintenanceDb }));

const { chooseLanguageAction } = await import("./actions");

/** The `locale` cookie values the action set, whether it called `set(name, value, …)` or `set({ name, value })`. */
function localeCookiesSet(): string[] {
  return cookieJar.set.mock.calls
    .map(([first, second]) => (typeof first === "string" ? { name: first, value: second } : first))
    .filter((cookie: { name: string }) => cookie.name === "locale")
    .map((cookie: { value: string }) => cookie.value);
}

beforeEach(() => {
  vi.clearAllMocks();
  session.current = null;
});

describe("chooseLanguageAction without a session", () => {
  it("sets the locale cookie", async () => {
    await chooseLanguageAction("he");

    expect(localeCookiesSet()).toEqual(["he"]);
  });

  it("saves nothing", async () => {
    await chooseLanguageAction("he");

    expect(database.withAccess).not.toHaveBeenCalled();
    expect(database.getDb).not.toHaveBeenCalled();
    expect(database.getMaintenanceDb).not.toHaveBeenCalled();
  });

  it("sets English for a language we don't have", async () => {
    await chooseLanguageAction('he" onload="x');

    expect(localeCookiesSet()).toEqual(["en"]);
  });
});
