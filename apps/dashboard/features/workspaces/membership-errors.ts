// Message keys (ADR-0011): the members page translates them.
export const LAST_ADMIN = "members.errors.lastAdmin";
export const ADMINS_ONLY = "members.errors.adminsOnly";
export const NOT_A_MEMBER = "members.errors.notAMember";
export const UNKNOWN_PARTNER = "members.errors.unknownPartner";

/** What a membership change can come to (see `changeMembership` in `actions.ts`). */
export type MembershipResult = "done" | "not-a-member" | "not-an-admin" | "last-admin" | "unknown-partner";

const MESSAGES: Record<Exclude<MembershipResult, "done">, string> = {
  "not-a-member": NOT_A_MEMBER,
  "not-an-admin": ADMINS_ONLY,
  "last-admin": LAST_ADMIN,
  "unknown-partner": UNKNOWN_PARTNER,
};

/** The message key to show for a membership change, or undefined when it was made. */
export function membershipError(result: MembershipResult): string | undefined {
  return result === "done" ? undefined : MESSAGES[result];
}
