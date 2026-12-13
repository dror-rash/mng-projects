import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { withAccess } from "./client";
import { getMaintenanceDb } from "./maintenance";
import * as schema from "./schema";
import { saveLocale, savedLocale } from "./user-preference";

// The helpers the zones use for each user's language (task 095), inside `withAccess` as that user.

const run = crypto.randomUUID().slice(0, 8);
const ids = { me: `${run}-me`, other: `${run}-other` };

beforeAll(async () => {
  await getMaintenanceDb()
    .insert(schema.user)
    .values(Object.values(ids).map((id) => ({ id, name: id, email: `${id}@example.test` })));
});

afterAll(async () => {
  await getMaintenanceDb().execute(sql`delete from "user" where id in (${ids.me}, ${ids.other})`);
});

describe("savedLocale", () => {
  it("is null before I choose", async () => {
    expect(await withAccess(ids.other, () => savedLocale(ids.other))).toBeNull();
  });

  it("is what I saved last", async () => {
    await withAccess(ids.me, () => saveLocale(ids.me, "he"));
    expect(await withAccess(ids.me, () => savedLocale(ids.me))).toBe("he");

    await withAccess(ids.me, () => saveLocale(ids.me, "en"));
    expect(await withAccess(ids.me, () => savedLocale(ids.me))).toBe("en");
  });

  it("doesn't read another user's choice", async () => {
    await withAccess(ids.me, () => saveLocale(ids.me, "he"));

    expect(await withAccess(ids.other, () => savedLocale(ids.me))).toBeNull();
  });
});
