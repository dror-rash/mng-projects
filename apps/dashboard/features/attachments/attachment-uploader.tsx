"use client";

import { Button } from "@repo/ui/button";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Fragment, useRef, useState } from "react";

import { useErrorText } from "@/features/forms/use-error-text";

import { acceptFor, type AttachmentKind, uploadLabelKey } from "./attachment-limits";
import { finishUploadAction, startUploadAction } from "./actions";

/**
 * "Add photos" and "Add files" (task 059), or "Upload a report" (task 064): each file goes straight to
 * storage through a signed URL, one after another, then the server confirms it. On phones "Add photos" opens
 * the camera or the library. The project comes from the section's hidden `projectId` field, so the page and
 * the form agree on it. Text from the `attachments` messages, the server's refusals too (keys; task 100): the page
 * wraps it in `ClientMessages` with that namespace.
 */
export function AttachmentUploader({
  visitId,
  kinds = ["photo", "file"],
}: {
  visitId: string | null;
  kinds?: readonly AttachmentKind[];
}) {
  const router = useRouter();
  const t = useTranslations("attachments");
  const errorText = useErrorText();
  const container = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(kind: AttachmentKind, file: File) {
    const projectId = container.current?.closest("section")?.querySelector<HTMLInputElement>('input[name="projectId"]')?.value ?? "";
    const attachmentId = crypto.randomUUID();
    try {
      const start = await startUploadAction({
        attachmentId,
        projectId,
        visitId,
        kind,
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        size: file.size,
      });
      if (!start.ok) return errorText(start.error);
      const sent = await fetch(start.uploadUrl, { method: "PUT", headers: start.headers, body: file });
      if (!sent.ok) return t("failed", { name: file.name });
      const finish = await finishUploadAction({ attachmentId });
      // `errorText` gives back a non-empty error; the fallback only satisfies the message value's type.
      return finish.ok ? null : t("refused", { name: file.name, reason: errorText(finish.error) ?? finish.error });
    } catch {
      return t("failed", { name: file.name });
    }
  }

  async function addAll(kind: AttachmentKind, input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus(null);
    const added: string[] = [];
    for (const file of files) {
      setStatus(t("adding", { name: file.name }));
      const failed = await upload(kind, file);
      if (failed) {
        setError(failed);
        break;
      }
      added.push(file.name);
    }
    setStatus(added.length > 0 ? t("added", { names: added.join(", ") }) : null);
    setBusy(false);
    router.refresh();
  }

  const picker = (kind: AttachmentKind, label: string) => (
    <Fragment key={kind}>
      <input
        type="file"
        aria-label={label}
        accept={acceptFor(kind)}
        {...(kind === "photo" && { capture: "environment" as const })}
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => addAll(kind, e.currentTarget)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={(e) => (e.currentTarget.previousElementSibling as HTMLInputElement).click()}
      >
        {label}
      </Button>
    </Fragment>
  );

  return (
    <div ref={container} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind) => picker(kind, t(uploadLabelKey(kind))))}
      </div>
      <p role="status" className="text-xs text-muted-foreground">{status}</p>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">{error}</p>
      )}
    </div>
  );
}
