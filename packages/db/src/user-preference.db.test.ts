import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getDb, withAccess } from "./client";
import { CHECK, errorCode } from "./db-test-fixtures";
import { getMaintenanceDb } from "./maintenance";
import * as schema from "./schema";

// Each user's language (task 095) against the migrated database: `user_preference` holds one row per user, and a
// person reads, adds and changes only their own (RLS on `app.user_id`). Nobody deletes a row; it goes with its user.

const run = crypto.randomUUID().slice(0, 8);
const ids = { me: `${run}-me`, other: `${run}-other`, gone: `${run}-gone` };

/** RLS refusing a row (`with check`), or a missing grant. */
const INSUFFICIENT_PRIVILEGE = "42501";

async function as<T extends Record<string, unknown>>(userId: string, query: ReturnType<typeof sql>) {
  const result = await withAccess(userId, () => getDb().execute<T>(query));
  return result.rows;
}

/** The rows a write changed as `userId`. A refusal throws, so a test can't mistake it for "changed nothing". */
async function writeAs(userId: string, query: ReturnType<typeof sql>) {
  const result = await withAccess(userId, () => getDb().execute(query));
  return result.rowCount ?? 0;
}

const save = (userId: string, locale: string) =>
  sql`insert into user_preference (user_id, locale) values (${userId}, ${locale})
      on conflict (user_id) do update set locale = excluded.locale, updated_at = now()`;

beforeAll(async () => {
  await getMaintenanceDb()
    .insert(schema.user)
    .values(Object.values(ids).map((id) => ({ id, name: id, email: `${id}@example.test` })));
});

afterAll(async () => {
  await getMaintenanceDb().execute(sql`delete from "user" where id in (${ids.me}, ${ids.other}, ${ids.gone})`);
});

describe("my own language", () => {
  it("lets me save my language and read it back", async () => {
    expect(await writeAs(ids.me, save(ids.me, "he"))).toBe(1);

    expect(await as(ids.me, sql`select locale from user_preference where user_id = ${ids.me}`)).toEqual([{ locale: "he" }]);
  });

  it("lets me change my saved language", async () => {
    await writeAs(ids.me, save(ids.me, "he"));
    expect(await writeAs(ids.me, save(ids.me, "en"))).toBe(1);

    expect(await as(ids.me, sql`select locale from user_preference where user_id = ${ids.me}`)).toEqual([{ locale: "en" }]);
  });

  it("refuses a language we don't have", async () => {
    expect(await errorCode(withAccess(ids.me, () => getDb().execute(save(ids.me, "xx"))))).toBe(CHECK);
  });

  it("doesn't let me delete my row", async () => {
    await writeAs(ids.me, save(ids.me, "he"));

    expect(
      await errorCode(withAccess(ids.me, () => getDb().execute(sql`delete from user_preference where user_id = ${ids.me}`))),
    ).toBe(INSUFFICIENT_PRIVILEGE);
    const { rows } = await getMaintenanceDb().execute(sql`select 1 from user_preference where user_id = ${ids.me}`);
    expect(rows).toHaveLength(1);
  });
});

describe("another user's language", () => {
  it("is hidden from me", async () => {
    await getMaintenanceDb().execute(save(ids.other, "he"));

    expect(await as(ids.me, sql`select locale from user_preference where user_id = ${ids.other}`)).toEqual([]);
    expect(await as(ids.me, sql`select user_id from user_preference`)).not.toContainEqual({ user_id: ids.other });
  });

  it("can't be changed by me", async () => {
    await getMaintenanceDb().execute(save(ids.other, "he"));

    expect(await writeAs(ids.me, sql`update user_preference set locale = 'en' where user_id = ${ids.other}`)).toBe(0);
    const { rows } = await getMaintenanceDb().execute(sql`select locale from user_preference where user_id = ${ids.other}`);
    expect(rows).toEqual([{ locale: "he" }]);
  });

  it("can't be moved to another user by updating my own row", async () => {
    await writeAs(ids.me, save(ids.me, "he"));

    expect(
      await errorCode(
        withAccess(ids.me, () => getDb().execute(sql`update user_preference set user_id = ${ids.gone} where user_id = ${ids.me}`)),
      ),
    ).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("can't be saved by me for them", async () => {
    await getMaintenanceDb().execute(sql`delete from user_preference where user_id = ${ids.gone}`);

    expect(await errorCode(withAccess(ids.me, () => getDb().execute(save(ids.gone, "he"))))).toBe(INSUFFICIENT_PRIVILEGE);
  });

  it("can't be read or written without a user", async () => {
    await getMaintenanceDb().execute(save(ids.other, "he"));

    // Outside withAccess the database returns nothing (ADR-0006).
    const { rows } = await getDb().execute(sql`select user_id from user_preference where user_id = ${ids.other}`);
    expect(rows).toEqual([]);

    // Nor written: no user means no row passes the policies, so the insert is refused and the update finds nothing.
    await getMaintenanceDb().execute(sql`delete from user_preference where user_id = ${ids.gone}`);
    expect(await errorCode(getDb().execute(save(ids.gone, "he")))).toBe(INSUFFICIENT_PRIVILEGE);
    const updated = await getDb().execute(sql`update user_preference set locale = 'en' where user_id = ${ids.other}`);
    expect(updated.rowCount ?? 0).toBe(0);
    const after = await getMaintenanceDb().execute(sql`select locale from user_preference where user_id = ${ids.other}`);
    expect(after.rows).toEqual([{ locale: "he" }]);
  });
});

describe("the table's grants", () => {
  it("has row-level security, gives the app no delete and PUBLIC nothing", async () => {
    const { rows } = await getMaintenanceDb().execute<{ app_delete: boolean; public_any: boolean; rls: boolean }>(
      sql`select has_table_privilege('app_user', 'user_preference', 'DELETE') as app_delete,
                 has_table_privilege('public', 'user_preference', 'SELECT,INSERT,UPDATE,DELETE') as public_any,
                 c.relrowsecurity as rls
            from pg_class c where c.oid = 'public.user_preference'::regclass`,
    );
    expect(rows[0]).toEqual({ app_delete: false, public_any: false, rls: true });
  });

  it("goes with its user", async () => {
    const db = getMaintenanceDb();
    await db.insert(schema.user).values({ id: `${run}-leaver`, name: "Leaver", email: `${run}-leaver@example.test` });
    await db.execute(save(`${run}-leaver`, "he"));

    await db.execute(sql`delete from "user" where id = ${`${run}-leaver`}`);

    const { rows } = await db.execute(sql`select 1 from user_preference where user_id = ${`${run}-leaver`}`);
    expect(rows).toHaveLength(0);
  });
});
