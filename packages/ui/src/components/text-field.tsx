import * as React from "react";

import { FieldError } from "./field-error";
import { Input } from "./input";

type TextFieldProps = Omit<React.ComponentProps<typeof Input>, "id" | "name"> & {
  /** The input's id and name. */
  id: string;
  label: string;
  /** The field's error, shown under it as an alert that describes the input. */
  error?: string;
};

/** A labelled input with its own error tied to it (task 097: the login and sign-up fields). */
export function TextField({ id, label, error, ...input }: TextFieldProps) {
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
