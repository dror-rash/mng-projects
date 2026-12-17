/**
 * What may be uploaded (task 059): photos and files; reports (task 064) are a project's finished reports, with
 * the files' limits for now. The limits are *my call* until the owner answers open question 3 (sizes, counts,
 * retention); 20 MB covers phone photos. The server checks them before signing an upload and again on the
 * stored object. Labels are `attachments` message keys, refusals full `attachments.errors` keys (ADR-0011): the
 * client translates them.
 */
export const ATTACHMENT_KINDS = ["photo", "file", "report"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

/** The kinds listed in "Photos and files" (project and visit pages). */
export const GALLERY_KINDS = ["photo", "file"] as const satisfies readonly AttachmentKind[];

/** The kind listed in a project's "Reports" section (task 064). */
export const REPORT_KIND = "report" satisfies AttachmentKind;

/** Whether an upload of `kind` may belong to a visit: reports belong to the project only (task 064). */
export function allowedOnVisit(kind: AttachmentKind): boolean {
  return kind !== REPORT_KIND;
}

export function parseAttachmentKind(value: unknown): AttachmentKind | null {
  return ATTACHMENT_KINDS.find((k) => k === value) ?? null;
}

const MB = 1024 * 1024;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const FILE_TYPES = [
  ...PHOTO_TYPES,
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

type UploadLabelKey = "addPhotos" | "addFiles" | "uploadReport";

const LIMITS: Record<AttachmentKind, { labelKey: UploadLabelKey; types: string[]; maxBytes: number; typeError: string; sizeError: string }> = {
  photo: {
    labelKey: "addPhotos",
    types: PHOTO_TYPES,
    maxBytes: 20 * MB,
    typeError: "attachments.errors.photoType",
    sizeError: "attachments.errors.photoSize",
  },
  file: {
    labelKey: "addFiles",
    types: FILE_TYPES,
    maxBytes: 50 * MB,
    typeError: "attachments.errors.fileType",
    sizeError: "attachments.errors.fileSize",
  },
  report: {
    labelKey: "uploadReport",
    types: FILE_TYPES,
    maxBytes: 50 * MB,
    typeError: "attachments.errors.reportType",
    sizeError: "attachments.errors.reportSize",
  },
};

/** The `attachments` message key of a kind's upload button. */
export function uploadLabelKey(kind: AttachmentKind): UploadLabelKey {
  return LIMITS[kind].labelKey;
}

/** The accept attribute for a kind's file picker. */
export function acceptFor(kind: AttachmentKind): string {
  return LIMITS[kind].types.join(",");
}

/** The largest upload of `kind`, in bytes: signed into the upload URL, so storage refuses anything larger (task 085). */
export function maxUploadBytes(kind: AttachmentKind): number {
  return LIMITS[kind].maxBytes;
}

/** Why an upload of `kind` with this content type and size is refused (a message key), or null when it fits. */
export function uploadRefusal(kind: AttachmentKind, contentType: string, sizeBytes: number): string | null {
  const limits = LIMITS[kind];
  if (!limits.types.includes(contentType.toLowerCase())) return limits.typeError;
  if (sizeBytes <= 0) return "attachments.errors.empty";
  if (sizeBytes > limits.maxBytes) return limits.sizeError;
  return null;
}

/**
 * Why a stored upload of `kind`, started as `declaredType`, is refused when it is confirmed (a message key), or
 * null when it fits: it didn't arrive, it arrived as another type, or it breaks the kind's limits.
 */
export function storedUploadRefusal(
  kind: AttachmentKind,
  declaredType: string,
  stored: { contentType: string | null; size: number } | null,
): string | null {
  if (!stored) return "attachments.errors.didntArrive";
  if (stored.contentType !== declaredType) return "attachments.errors.notWhatItSaid";
  return uploadRefusal(kind, declaredType, stored.size);
}

/**
 * At most this many uploads of one person in one workspace may be unfinished (recorded, not yet confirmed)
 * at a time (task 087). The uploader sends files one at a time, so a normal user has one in progress plus
 * any their connection dropped; those count until they're cleared, an hour after they started.
 */
export const MAX_UNFINISHED_UPLOADS = 10;

/** Why a person with `unfinished` unconfirmed uploads in a workspace may not start another (a message key), or null (task 087). */
export function unfinishedUploadsRefusal(unfinished: number): string | null {
  return unfinished >= MAX_UNFINISHED_UPLOADS ? "attachments.errors.tooManyUploads" : null;
}
