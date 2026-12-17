"use client";

import { Button } from "@repo/ui/button";
import { CopyButton } from "@repo/ui/copy-button";
import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import { NativeSelect } from "@repo/ui/native-select";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { ASSIGNABLE_ROLES, roleChoiceValue } from "@/features/access/roles";
import { useErrorText } from "@/features/forms/use-error-text";

import { createInviteAction, type InviteState } from "./actions";
import { useRoleLabel } from "./member-forms";

/**
 * Creates an invite link for a role, or for a user of one of `partners`, and shows it once (only its hash
 * is stored). Auditor is chosen to start with: the least a link can give (ADR-0006). Its text comes from the
 * `members` and `role` messages.
 */
export function InviteForm({ workspaceId, partners }: { workspaceId: string; partners: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(createInviteAction, {});
  const t = useTranslations("members");
  const roleLabel = useRoleLabel();
  const error = useErrorText()(state.error, state.errorValues);
  const role = state.role ?? state.values?.role ?? "auditor";
  const roleText = useTranslations("role");
  // The role the created link gives, as the action named it (a `role` message).
  const linkRole = state.roleLabel ?? { key: "auditor" as const };
  const linkRoleText = "values" in linkRole ? roleText(linkRole.key, linkRole.values) : roleText(linkRole.key);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label htmlFor="invite-role" className="text-sm font-medium">{t("inviteRole")}</label>
          {/* Keyed on the role just submitted, so it stays chosen: React resets the form after a submit,
              and a select only applies defaultValue when it mounts. */}
          <NativeSelect
            key={role}
            id="invite-role"
            name="role"
            defaultValue={role}
            className="w-auto"
          >
            {ASSIGNABLE_ROLES.map((r) => (
              <option key={r.role} value={r.role}>
                {roleLabel(r.role, null)}
              </option>
            ))}
            {partners.map((p) => (
              <option key={p.id} value={roleChoiceValue("partner", p.id)}>
                {roleLabel("partner", p.name)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" size="sm" disabled={pending}>{t("createInvite")}</Button>
      </div>
      <FieldError message={error} />
      {state.link && (
        <div className="space-y-1">
          <label htmlFor="invite-link" className="text-sm font-medium">{t("inviteLink")}</label>
          <div className="flex gap-2">
            <Input id="invite-link" readOnly value={state.link} aria-describedby="invite-link-hint" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton value={state.link} label={t("copyInvite")} copiedLabel={t("copied")} failedLabel={t("copyFailed")} />
          </div>
          <p id="invite-link-hint" className="text-xs text-muted-foreground">
            {t("inviteHint", { role: linkRoleText })}
          </p>
        </div>
      )}
    </form>
  );
}
