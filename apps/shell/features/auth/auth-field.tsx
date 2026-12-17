import { FieldError } from "@repo/ui/field-error";
import { Input } from "@repo/ui/input";
import type { ComponentProps } from "react";

type AuthFieldProps = Omit<ComponentProps<typeof Input>, "id" | "name"> & {
  /** The input's id and name. */
  id: string;
  label: string;
  /** The translated error for this field, shown under it as an alert. */
  error?: string;
};

/** A login or sign-up field: its label, its input, and its own error tied to it (task 097). */
export function AuthField({ id, label, error, ...input }: AuthFieldProps) {
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}
