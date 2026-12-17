"use client";

import { Button } from "@repo/ui/button";
import { FieldError } from "@repo/ui/field-error";
import { NativeSelect } from "@repo/ui/native-select";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import type { FormState } from "@/features/forms/form-state";
import { useErrorText } from "@/features/forms/use-error-text";

import { assignCustomerAction, unassignCustomerAction } from "./actions";

type Customer = { id: string; name: string; label: string };

/** Assigns one of the customers not yet assigned to the partner (admins only). Its text: the `partnerPage` messages. */
export function AssignCustomerForm({ partnerId, customers }: { partnerId: string; customers: Customer[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(assignCustomerAction, {});
  const t = useTranslations("partnerPage");
  const chosen = state.values?.organizationId ?? "";
  // The action answers with a catalogue key (ADR-0011).
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="space-y-1">
      <input type="hidden" name="partnerId" value={partnerId} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label htmlFor="organizationId" className="text-sm font-medium">{t("customer")}</label>
          {/* Keyed on the submitted value: React resets the form after a submit, and a select only applies
              defaultValue when it mounts. */}
          <NativeSelect
            key={chosen}
            id="organizationId"
            name="organizationId"
            defaultValue={chosen}
            className="w-auto"
            {...(error ? { "aria-invalid": true, "aria-describedby": "organizationId-error" } : {})}
          >
            <option value="">{t("chooseCustomer")}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" size="sm" disabled={pending}>{t("assign")}</Button>
      </div>
      <FieldError id="organizationId-error" message={error} />
    </form>
  );
}

/** Takes one customer away from the partner (admins only). */
export function UnassignCustomerForm({ partnerId, customer }: { partnerId: string; customer: Customer }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(unassignCustomerAction, {});
  const t = useTranslations("partnerPage");
  const error = useErrorText()(state.error, state.errorValues);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="partnerId" value={partnerId} />
      <input type="hidden" name="organizationId" value={customer.id} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        {t.rich("unassign", { name: customer.name, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
      </Button>
      <FieldError message={error} />
    </form>
  );
}
