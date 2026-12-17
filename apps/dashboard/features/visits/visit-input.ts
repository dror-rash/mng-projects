import { cleanText } from "@/features/forms/clean-text";
import { type CalendarDate, parseDueDate } from "@/features/tasks/due-dates";

/** A visit from its form (task 058): the client-made id, the day, who was there and the notes (null when none). */
export type VisitInput = { visitId: string; visitedOn: CalendarDate; memberIds: string[]; notes: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Parses the visit form; errors are `visitForm` message keys (ADR-0011). The day is required and not after `today` (UTC); at least one person. The people
 * still have to be the project's choices (checked by the action). A client id that isn't a UUID means a
 * tampered form: it throws, like other tampered ids.
 */
export function parseVisitInput(
  formData: FormData,
  today: CalendarDate,
): { ok: true; value: VisitInput } | { ok: false; field: "visitedOn" | "memberIds"; error: string } {
  const visitId = String(formData.get("visitId") ?? "");
  if (!UUID.test(visitId)) {
    throw new Error("Invalid visit id");
  }
  const day = parseDueDate(formData.get("visitedOn"));
  const visitedOn = day.ok ? day.value : null;
  if (!visitedOn) {
    return { ok: false, field: "visitedOn", error: "visitForm.errors.chooseDate" };
  }
  if (visitedOn > today) {
    return { ok: false, field: "visitedOn", error: "visitForm.errors.inFuture" };
  }
  const memberIds = [...new Set(formData.getAll("memberIds").map(String).filter(Boolean))];
  if (memberIds.length === 0) {
    return { ok: false, field: "memberIds", error: "visitForm.errors.chooseWho" };
  }
  const notes = cleanText(formData.get("notes"));
  return { ok: true, value: { visitId, visitedOn, memberIds, notes: notes || null } };
}
