"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { NativeSelect } from "@repo/ui/native-select";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { ASSIGNABLE_ROLES, parseWorkspaceRole, roleChoiceMessage, roleChoiceText, roleChoiceValue } from "@/features/access/roles";
import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { changeRoleAction, removeMemberAction, revokeInviteAction } from "./actions";

/** What the members page's forms get about a member: no email (it stays server-rendered). */
type Member = { userId: string; name: string; role: string; partnerId?: string | null; partnerName?: string | null };

type Partner = { id: string; name: string };

const hidden = (chunks: React.ReactNode) => <span className="sr-only">{chunks}</span>;

/** A role choice's label in the page's language, from the `role` messages (see `roleChoiceMessage`). */
export function useRoleLabel() {
  const t = useTranslations("role");
  return (role: string, partnerName: string | null) => roleChoiceText(t, roleChoiceMessage(role, partnerName));
}

/**
 * Changes a member's role: Admin, Auditor or a user of one of `partners`. Errors (e.g. the last admin) show on the
 * row. These forms' text comes from the `members` and `role` messages.
 */
export function ChangeRoleForm({ workspaceId, member, partners }: { workspaceId: string; member: Member; partners: Partner[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(changeRoleAction, {});
  const t = useTranslations("members");
  const roleLabel = useRoleLabel();
  const error = useErrorText()(state.error, state.errorValues);
  const selectId = `role-${member.userId}`;
  const current = roleChoiceValue(member.role, member.partnerId ?? null);
  const options = [
    ...ASSIGNABLE_ROLES.map((r) => ({ value: r.role as string, label: roleLabel(r.role, null) })),
    ...partners.map((p) => ({ value: roleChoiceValue("partner", p.id), label: roleLabel("partner", p.name) })),
  ];
  const listed = options.some((o) => o.value === current);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="userId" value={member.userId} />
      <div className="flex items-center gap-2">
        <label htmlFor={selectId} className="sr-only">{t("roleFor", { name: member.name })}</label>
        {/* Keyed on the saved role: React resets the form after a submit, and a select only applies
            defaultValue when it mounts. */}
        <NativeSelect key={current} id={selectId} name="role" defaultValue={current} className="h-8 w-auto">
          {/* A role that can't be given here still shows, disabled: a known one by its label, an unknown stored
              one as it is stored (not as Auditor, which would look like the real Auditor option). */}
          {!listed && (
            <option value={current} disabled>
              {parseWorkspaceRole(member.role) ? roleLabel(member.role, member.partnerName ?? null) : member.role}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {t.rich("changeRole", { name: member.name, hidden })}
        </Button>
      </div>
      <FieldError message={error} />
    </form>
  );
}

/** Removes a member; optionally also revokes the open invite links so the old link can't bring them back. */
export function RemoveMemberForm({
  workspaceId,
  member,
  hasOpenInvites,
}: {
  workspaceId: string;
  member: Member;
  hasOpenInvites: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(removeMemberAction, {});
  const t = useTranslations("members");
  const error = useErrorText()(state.error, state.errorValues);
  const checkboxId = `revoke-invites-${member.userId}`;

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="userId" value={member.userId} />
      <div className="flex items-center gap-2">
        {hasOpenInvites && (
          <label htmlFor={checkboxId} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input id={checkboxId} type="checkbox" name="revokeInvites" className="size-3.5 accent-primary" />
            {t("alsoRevoke")}
          </label>
        )}
        <Button type="submit" variant="ghost" size="sm" disabled={pending}>
          {t.rich("remove", { name: member.name, hidden })}
        </Button>
      </div>
      <FieldError message={error} />
    </form>
  );
}

/** Revokes one invite link. A link already revoked elsewhere shows an error on its row. */
export function RevokeInviteForm({ workspaceId, inviteId, created }: { workspaceId: string; inviteId: string; created: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(revokeInviteAction, {});
  const t = useTranslations("members");
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="inviteId" value={inviteId} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {t.rich("revoke", { created, hidden })}
      </Button>
      <FieldError message={error} />
    </form>
  );
}
