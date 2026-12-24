import { describe, expect, it } from "vitest";
import {
  checkResumeFile,
  hasZipMagicBytes,
  MAX_UPLOAD_BYTES,
  validateCodebaseArchiveFile,
  validateResumeFile,
} from "@/lib/utils/file-validation";

const TOO_LARGE = "Il file è troppo grande. Dimensione massima: 4 MB";

describe("validateResumeFile", () => {
  it.each(["cv.pdf", "cv.doc", "cv.docx", "CV.PDF", "mario.rossi.PdF"])(
    "accepts %s, whatever type the browser gives",
    (name) => {
      for (const type of ["", "application/pdf", "application/octet-stream"]) {
        expect(validateResumeFile(new File(["x"], name, { type }))).toEqual({
          valid: true,
        });
      }
    },
  );

  it.each(["cv.html", "cv.pdf.html", "cv.zip", "cv.png", "cv", "pdf.", "toString"])(
    "refuses %s, even declared as a PDF",
    (name) => {
      expect(
        validateResumeFile(new File(["x"], name, { type: "application/pdf" })),
      ).toEqual({
        valid: false,
        error: "Formato file non supportato. Usa PDF, DOC o DOCX",
      });
    },
  );

  it("accepts a file of the largest size and refuses one byte more", () => {
    const file = (size: number) => new File([new Uint8Array(size)], "cv.pdf");
    expect(validateResumeFile(file(MAX_UPLOAD_BYTES)).valid).toBe(true);
    expect(validateResumeFile(file(MAX_UPLOAD_BYTES + 1))).toEqual({
      valid: false,
      error: TOO_LARGE,
    });
  });
});

describe("checkResumeFile", () => {
  const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1]);
  const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]);

  it.each<[string, BlobPart]>([
    ["cv.pdf", "%PDF-1.7\n"],
    ["cv.pdf", "\n\n%PDF-1.4\n"],
    ["cv.doc", OLE],
    ["cv.doc", "{\\rtf1\\ansi"],
    ["cv.docx", ZIP],
  ])("accepts %s with its own content", async (name, content) => {
    expect(await checkResumeFile(new File([content], name))).toEqual({
      valid: true,
    });
  });

  it.each<[string, BlobPart]>([
    ["cv.pdf", "<html><script>alert(1)</script></html>"],
    ["cv.pdf", ZIP],
    ["cv.pdf", ""],
    ["cv.doc", "<html></html>"],
    ["cv.docx", OLE],
    ["cv.docx", "%PDF-1.7\n"],
  ])("refuses %s with other content", async (name, content) => {
    expect(await checkResumeFile(new File([content], name))).toEqual({
      valid: false,
      error: expect.stringContaining("non corrisponde al formato"),
    });
  });

  it("refuses a name that is not a CV before reading the content", async () => {
    expect(await checkResumeFile(new File(["%PDF-1.7"], "cv.html"))).toEqual({
      valid: false,
      error: "Formato file non supportato. Usa PDF, DOC o DOCX",
    });
  });
});

describe("validateCodebaseArchiveFile", () => {
  const archive = (size: number, name = "starter.zip", type = "application/zip") =>
    validateCodebaseArchiveFile({ size, name, type } as File);

  it("accepts a ZIP up to the largest size", () => {
    expect(archive(MAX_UPLOAD_BYTES)).toEqual({ valid: true });
    expect(archive(MAX_UPLOAD_BYTES + 1)).toEqual({ valid: false, error: TOO_LARGE });
  });

  it("refuses an empty file, another extension and another type", () => {
    expect(archive(0).valid).toBe(false);
    expect(archive(9, "code.tar.gz").valid).toBe(false);
    expect(archive(9, "fake.zip", "text/html").valid).toBe(false);
  });
});

describe("hasZipMagicBytes", () => {
  it("tells a ZIP by its first bytes", () => {
    const starts = (...bytes: number[]) => hasZipMagicBytes(new Uint8Array(bytes));
    expect(starts(0x50, 0x4b, 0x03, 0x04)).toBe(true);
    expect(starts(0x50, 0x4b, 0x05, 0x06)).toBe(true);
    expect(starts(0x25, 0x50, 0x44, 0x46)).toBe(false);
    expect(starts(0x50, 0x4b)).toBe(false);
  });
});
