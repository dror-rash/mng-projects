import { sql } from "drizzle-orm";

import { getDb } from "./client";

/**
 * The language `userId` saved (task 095), or null before they choose. Inside `withAccess` as that user: the
 * row-level security shows nobody else's row. The value is whatever the column holds; parse it before use.
 */
export async function savedLocale(userId: string): Promise<string | null> {
  const { rows } = await getDb().execute<{ locale: string }>(
    sql`select locale from user_preference where user_id = ${userId}`,
  );
  return rows[0]?.locale ?? null;
}

/**
 * Saves `userId`'s language inside `withAccess` as that user: adds their row, or changes it. The runtime role
 * may update only the language and its time (migration 0047), so this names the columns itself.
 */
export async function saveLocale(userId: string, locale: string) {
  await getDb().execute(
    sql`insert into user_preference (user_id, locale) values (${userId}, ${locale})
        on conflict (user_id) do update set locale = excluded.locale, updated_at = now()`,
  );
}
