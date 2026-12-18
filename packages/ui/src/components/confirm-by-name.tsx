import * as React from "react";

import { Button } from "./button";
import { FieldError } from "./field-error";
import { Input } from "./input";

type ConfirmByNameProps = {
  /** The destructive button's label, e.g. "Delete workspace". */
  action: string;
  error?: string;
  pending?: boolean;
  /** Prefix for element ids, when the page has more than one. */
  id?: string;
  /** The field's label in the page's language ("Type the name to confirm"). */
  label: string;
  /** What to type, in the page's language, with `name` in bold (task 133: no English default). */
  hint: React.ReactNode;
};

/**
 * The fields of a "type the name to confirm" form for something that can't be undone. The caller owns
 * the <form> and says what to type in `hint`; the typed name is posted as `confirmName`, and the server checks it.
 */
export function ConfirmByName({ action, error, pending = false, id = "confirm-name", label, hint }: ConfirmByNameProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <p id={hintId} className="text-sm text-muted-foreground">
        {hint}
      </p>
      <div className="flex flex-wrap items-start gap-2">
        <Input
          id={id}
          name="confirmName"
          autoComplete="off"
          required
          className="sm:max-w-xs"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        />
        <Button type="submit" variant="destructive" disabled={pending}>{action}</Button>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
