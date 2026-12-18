import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { currentSession } from "@/features/auth/require-session";

import type en from "../../messages/en.json";

type TitleKey = keyof typeof en.meta.titles;
/** Titles with the record's name in them ("Customer: {name}"). */
export type RecordTitleKey = Extract<
  TitleKey,
  | "project" | "editProject" | "copyProject" | "deleteProject" | "task" | "reading" | "customer" | "editCustomer"
  | "deleteCustomer" | "editContact" | "site" | "editSite" | "deleteSite" | "readingForm" | "partner"
>;
/** Titles of their own ("My tasks"); `visit` takes the visit's day. */
export type PageTitleKey = Exclude<TitleKey, RecordTitleKey>;

/**
 * A page's own tab title (task 133, owner 2026-12-18), from the `meta.titles` catalogue namespace; the root layout's
 * template adds " · Waypoint". `inLayoutSegment` is for the root page: Next applies a layout's template only to the
 * segments below it, so the template is applied here.
 */
export async function pageTitle(
  key: PageTitleKey,
  { values, inLayoutSegment = false }: { values?: Record<string, string>; inLayoutSegment?: boolean } = {},
): Promise<Metadata> {
  const [t, meta] = await Promise.all([getTranslations("meta.titles"), getTranslations("meta")]);
  const title = t(key, values);
  return { title: inLayoutSegment ? { absolute: meta("template").replace("%s", title) } : title };
}

/**
 * A record page's title with the record's name (isolated in Hebrew). `read` looks the name up with the page's own
 * access-checked query (cached for the request, so the page doesn't read twice). Without a session or a record I
 * can see it returns nothing, so the zone's default title shows and the page answers (login or not found).
 */
export async function recordTitle(key: RecordTitleKey, read: (userId: string) => Promise<string | null | undefined>): Promise<Metadata> {
  const session = await currentSession();
  if (!session) return {};
  const name = await read(session.user.id);
  if (name === null || name === undefined) return {};
  const t = await getTranslations("meta.titles");
  return { title: t(key, { name }) };
}
