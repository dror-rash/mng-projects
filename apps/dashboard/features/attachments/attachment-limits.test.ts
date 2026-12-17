import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import he from "../../messages/he.json";

import {
  allowedOnVisit,
  GALLERY_KINDS,
  parseAttachmentKind,
  REPORT_KIND,
  storedUploadRefusal,
  unfinishedUploadsRefusal,
  uploadLabelKey,
  uploadRefusal,
} from "./attachment-limits";

const MB = 1024 * 1024;

describe("parseAttachmentKind", () => {
  it("knows photos, files and reports, nothing else", () => {
    expect(parseAttachmentKind("photo")).toBe("photo");
    expect(parseAttachmentKind("file")).toBe("file");
    expect(parseAttachmentKind("report")).toBe("report");
    expect(parseAttachmentKind("Report")).toBeNull();
    expect(parseAttachmentKind("x")).toBeNull();
    expect(parseAttachmentKind(undefined)).toBeNull();
  });
});

describe("uploadRefusal", () => {
  it("takes JPEG, PNG, WebP and HEIC photos up to 20 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/heic"]) {
      expect(uploadRefusal("photo", type, 20 * MB)).toBeNull();
    }
    expect(uploadRefusal("photo", "text/plain", 10)).toBe("attachments.errors.photoType");
    expect(uploadRefusal("photo", "image/jpeg", 20 * MB + 1)).toBe("attachments.errors.photoSize");
  });

  it("takes documents and images as files up to 50 MB", () => {
    for (const type of ["application/pdf", "text/csv", "text/plain", "image/png", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]) {
      expect(uploadRefusal("file", type, 50 * MB)).toBeNull();
    }
    expect(uploadRefusal("file", "application/x-msdownload", 10)).toBe("attachments.errors.fileType");
    expect(uploadRefusal("file", "application/pdf", 50 * MB + 1)).toBe("attachments.errors.fileSize");
  });

  it("takes the files' documents and images as reports up to 50 MB, with report messages", () => {
    for (const type of ["application/pdf", "text/csv", "text/plain", "image/jpeg", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]) {
      expect(uploadRefusal("report", type, 50 * MB)).toBeNull();
    }
    expect(uploadRefusal("report", "video/mp4", 10)).toBe("attachments.errors.reportType");
    expect(uploadRefusal("report", "application/octet-stream", 10)).toBe("attachments.errors.reportType");
    expect(uploadRefusal("report", "application/pdf", 50 * MB + 1)).toBe("attachments.errors.reportSize");
    expect(uploadRefusal("report", "application/pdf", 0)).toBe("attachments.errors.empty");
  });

  it("refuses empty files", () => {
    expect(uploadRefusal("file", "application/pdf", 0)).toBe("attachments.errors.empty");
  });
});

describe("storedUploadRefusal", () => {
  it("refuses an upload that didn't arrive, or arrived as another type, then checks the kind's limits", () => {
    expect(storedUploadRefusal("photo", "image/jpeg", null)).toBe("attachments.errors.didntArrive");
    expect(storedUploadRefusal("photo", "image/jpeg", { contentType: "image/png", size: 10 })).toBe("attachments.errors.notWhatItSaid");
    expect(storedUploadRefusal("photo", "image/jpeg", { contentType: "image/jpeg", size: 21 * MB })).toBe("attachments.errors.photoSize");
    expect(storedUploadRefusal("photo", "image/jpeg", { contentType: "image/jpeg", size: 10 })).toBeNull();
  });
});

describe("uploadLabelKey", () => {
  it("names each kind's upload button, in English and Hebrew", () => {
    const kinds = ["photo", "file", "report"] as const;
    expect(kinds.map((kind) => en.attachments[uploadLabelKey(kind)])).toEqual(["Add photos", "Add files", "Upload a report"]);
    expect(kinds.map((kind) => he.attachments[uploadLabelKey(kind)])).toEqual(["הוספת תמונות", "הוספת קבצים", "העלאת דוח"]);
  });
});

describe("refusal messages", () => {
  it("are keys both catalogues have", () => {
    const refusals = [
      uploadRefusal("photo", "text/plain", 10),
      uploadRefusal("photo", "image/jpeg", 21 * MB),
      uploadRefusal("file", "video/mp4", 10),
      uploadRefusal("file", "application/pdf", 51 * MB),
      uploadRefusal("report", "video/mp4", 10),
      uploadRefusal("report", "application/pdf", 51 * MB),
      uploadRefusal("file", "application/pdf", 0),
      unfinishedUploadsRefusal(10),
      storedUploadRefusal("photo", "image/jpeg", null),
      storedUploadRefusal("photo", "image/jpeg", { contentType: "image/png", size: 10 }),
    ];
    for (const key of refusals) {
      const [, name] = key!.split(".errors.");
      expect(en.attachments.errors).toHaveProperty(name!);
      expect(he.attachments.errors).toHaveProperty(name!);
    }
  });
});

describe("GALLERY_KINDS and REPORT_KIND", () => {
  it("puts photos and files in Photos and files, and reports apart", () => {
    expect(GALLERY_KINDS).toEqual(["photo", "file"]);
    expect(REPORT_KIND).toBe("report");
  });
});

describe("allowedOnVisit", () => {
  it("lets photos and files be added to a visit, but not reports", () => {
    expect(allowedOnVisit("photo")).toBe(true);
    expect(allowedOnVisit("file")).toBe(true);
    expect(allowedOnVisit("report")).toBe(false);
  });
});

describe("unfinishedUploadsRefusal", () => {
  it("lets a person have up to 10 unfinished uploads in a workspace, and refuses the 11th", () => {
    expect(unfinishedUploadsRefusal(0)).toBeNull();
    expect(unfinishedUploadsRefusal(9)).toBeNull();
    expect(unfinishedUploadsRefusal(10)).toBe("attachments.errors.tooManyUploads");
    expect(unfinishedUploadsRefusal(25)).toBe("attachments.errors.tooManyUploads");
  });
});
