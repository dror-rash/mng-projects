import { cleanText } from "@/features/forms/clean-text";

export type SiteInput = {
  name: string;
  address: string | null;
  accessNotes: string | null;
  /** Decimal strings, as Postgres `numeric` takes and returns them; both set or both null. */
  latitude: string | null;
  longitude: string | null;
};

/** `error` is a key in the catalogue (ADR-0011), filled in with `values`: the form translates it. */
type Result = { ok: true; value: SiteInput } | { ok: false; field: string; error: string; values?: Record<string, number> };

const MAX = { name: 200, address: 500, accessNotes: 5000 };

/** A decimal with at most 6 places, the column's scale. */
const DECIMAL = /^-?\d{1,3}(\.\d{1,6})?$/;

function coordinate(raw: string, limit: number): string | null | "invalid" {
  if (!raw) return null;
  if (!DECIMAL.test(raw)) return "invalid";
  return Math.abs(Number(raw)) <= limit ? raw : "invalid";
}

/** The site form (task 054): name required; coordinates optional, in range, both or neither. */
export function parseSiteInput(formData: FormData): Result {
  const text = (field: string) => cleanText(formData.get(field));
  const optional = (field: string) => text(field) || null;

  const name = text("name");
  if (!name) return { ok: false, field: "name", error: "siteForm.errors.nameRequired" };
  if (name.length > MAX.name) return { ok: false, field: "name", error: "siteForm.errors.nameTooLong", values: { max: MAX.name } };
  if (text("address").length > MAX.address) {
    return { ok: false, field: "address", error: "siteForm.errors.addressTooLong", values: { max: MAX.address } };
  }
  if (text("accessNotes").length > MAX.accessNotes) {
    return { ok: false, field: "accessNotes", error: "siteForm.errors.accessNotesTooLong", values: { max: MAX.accessNotes } };
  }

  const rawLatitude = text("latitude");
  const rawLongitude = text("longitude");
  if (!rawLatitude !== !rawLongitude) {
    return { ok: false, field: rawLatitude ? "longitude" : "latitude", error: "siteForm.errors.bothCoordinates" };
  }
  const latitude = coordinate(rawLatitude, 90);
  if (latitude === "invalid") return { ok: false, field: "latitude", error: "siteForm.errors.invalidLatitude" };
  const longitude = coordinate(rawLongitude, 180);
  if (longitude === "invalid") return { ok: false, field: "longitude", error: "siteForm.errors.invalidLongitude" };

  return { ok: true, value: { name, address: optional("address"), accessNotes: optional("accessNotes"), latitude, longitude } };
}
