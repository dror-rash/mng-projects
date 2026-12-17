import { cleanText } from "@/features/forms/clean-text";

import { type OrganizationStatus, parseOrganizationStatus } from "./organization-kinds";

export type OrganizationInput = {
  name: string;
  status: OrganizationStatus;
  email: string | null;
  phone: string | null;
  address: string | null;
  website: string | null;
  companyId: string | null;
  about: string | null;
  tags: string[];
  /**
   * The company this one is part of (task 053): `undefined` when the form has no "Part of" field (keep it),
   * `null` for "None", else the chosen id. The action checks it is one of the offered choices.
   */
  parentId?: string | null;
};

/** `error` is a key in the catalogue (ADR-0011), filled in with `values`: the form translates it. */
type Result =
  | { ok: true; value: OrganizationInput }
  | { ok: false; field: string; error: string; values?: Record<string, number> };

// No query/fragment/list characters: the address ends up in a mailto: link.
const EMAIL = /^[^\s@?&#,<>"]+@[^\s@?&#,<>"]+\.[^\s@?&#,<>"]+$/;

const MAX = { name: 200, short: 200, website: 2048, address: 500, about: 5000, tag: 50, tags: 20 };

export function isValidEmail(value: string): boolean {
  return EMAIL.test(value);
}

/** Comma-separated tags, trimmed, without duplicates (case-insensitive; the first spelling wins). */
export function normalizeTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const tag of raw.split(",").map((t) => t.trim())) {
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      tags.push(tag);
    }
  }
  return tags;
}

/**
 * A canonical http(s) address, with https:// added when no scheme is given, or null if it isn't usable.
 * Only "scheme://" counts as a scheme, so "acme.example:8080" is a host and port. Addresses with
 * a user name ("https://acme.com@evil.example") are refused: they show one host and open another.
 */
function normalizeWebsite(raw: string): string | null {
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".")) return null;
  if (url.username || url.password) return null;
  const bare = url.pathname === "/" && !url.search && !url.hash;
  return bare ? url.href.slice(0, -1) : url.href;
}

export function parseOrganizationInput(formData: FormData): Result {
  const text = (field: string) => cleanText(formData.get(field));
  const optional = (field: string) => text(field) || null;
  const tooLong = (field: string, max: number): Result | null =>
    text(field).length > max ? { ok: false, field, error: `customerForm.errors.${field}TooLong`, values: { max } } : null;

  const name = text("name");
  if (!name) return { ok: false, field: "name", error: "customerForm.errors.nameRequired" };

  const lengthError =
    tooLong("name", MAX.name) ??
    tooLong("email", MAX.short) ??
    tooLong("phone", MAX.short) ??
    tooLong("website", MAX.website) ??
    tooLong("companyId", MAX.short) ??
    tooLong("address", MAX.address) ??
    tooLong("about", MAX.about);
  if (lengthError) return lengthError;

  const status = parseOrganizationStatus(text("status"));
  if (!status) return { ok: false, field: "status", error: "customerForm.errors.chooseStatus" };

  const email = optional("email");
  if (email && !isValidEmail(email)) return { ok: false, field: "email", error: "customerForm.errors.invalidEmail" };

  const rawWebsite = optional("website");
  const website = rawWebsite ? normalizeWebsite(rawWebsite) : null;
  if (rawWebsite && !website) return { ok: false, field: "website", error: "customerForm.errors.invalidWebsite" };

  const tags = normalizeTags(text("tags"));
  if (tags.length > MAX.tags) return { ok: false, field: "tags", error: "customerForm.errors.tooManyTags", values: { max: MAX.tags } };
  if (tags.some((t) => t.length > MAX.tag)) {
    return { ok: false, field: "tags", error: "customerForm.errors.tagTooLong", values: { max: MAX.tag } };
  }

  return {
    ok: true,
    value: {
      name,
      status,
      email,
      phone: optional("phone"),
      address: optional("address"),
      website,
      companyId: optional("companyId"),
      about: optional("about"),
      tags,
      parentId: formData.has("parentId") ? optional("parentId") : undefined,
    },
  };
}
