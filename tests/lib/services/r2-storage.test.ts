import { beforeEach, describe, expect, it, vi } from "vitest";

/** What the bucket was asked, in order */
const requests = vi.hoisted(() => [] as { kind: string; input: Record<string, unknown> }[]);
vi.mock("@aws-sdk/client-s3", () => {
  const command = (kind: string) =>
    class {
      kind = kind;
      constructor(readonly input: Record<string, unknown>) {}
    };
  return {
    S3Client: class {
      send = async ({ kind, input }: (typeof requests)[number]) =>
        void requests.push({ kind, input });
    },
    PutObjectCommand: command("put"),
    DeleteObjectCommand: command("delete"),
  };
});

import {
  deleteCodebaseArchiveFromR2,
  deleteResumeFromR2,
  resumePublicUrl,
  uploadCodebaseArchiveToR2,
  uploadResumeToR2,
} from "@/lib/services/r2-storage";

const FILES = "https://files.example";

beforeEach(() => {
  requests.length = 0;
  vi.stubEnv("R2_PUBLIC_URL", FILES);
});

describe("uploadResumeToR2", () => {
  it.each([
    ["CV Mario.PDF", "pdf", "application/pdf"],
    ["cv.doc", "doc", "application/msword"],
    [
      "cv.docx",
      "docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  ])("serves %s by its extension, not by the declared type", async (name, extension, type) => {
    const file = new File(["%PDF-1.7"], name, { type: "text/html" });

    const url = await uploadResumeToR2(file, "cand-1");

    const [{ input }] = requests;
    expect(input).toMatchObject({ ContentType: type, ContentLength: 8 });
    expect(input.Key).toMatch(new RegExp(`^resumes/cand-1/\\d+\\.${extension}$`));
    expect(url).toBe(`${FILES}/${input.Key}`);
  });

  it("stores nothing that is not a CV", async () => {
    await expect(
      uploadResumeToR2(new File(["x"], "cv.html"), "cand-1"),
    ).rejects.toThrow();
    expect(requests).toEqual([]);
  });
});

describe("resumePublicUrl", () => {
  it("keeps a value that is already a URL", () => {
    expect(resumePublicUrl(`${FILES}/resumes/cv.pdf`)).toBe(
      `${FILES}/resumes/cv.pdf`,
    );
  });

  it("turns a bare key into the public URL", () => {
    expect(resumePublicUrl("resumes/cand1/cv.pdf")).toBe(
      `${FILES}/resumes/cand1/cv.pdf`,
    );
  });

  it("uses the r2.dev URL when no public base is set", () => {
    vi.stubEnv("R2_PUBLIC_URL", "");
    vi.stubEnv("R2_BUCKET_NAME", "bucket");
    vi.stubEnv("R2_ACCOUNT_ID", "account");
    expect(resumePublicUrl("/resumes/cv.pdf")).toBe(
      "https://bucket.account.r2.dev/resumes/cv.pdf",
    );
  });
});

/** Keys of the files deleted from the bucket */
const deleted = () =>
  requests.filter(({ kind }) => kind === "delete").map(({ input }) => input.Key);

describe("deleteResumeFromR2", () => {
  it("deletes the file an upload stored, whatever the public base", async () => {
    vi.stubEnv("R2_PUBLIC_URL", `${FILES}/`);
    const url = await uploadResumeToR2(new File(["%PDF-1.7"], "cv.pdf"), "cand-1");

    await deleteResumeFromR2(url);

    expect(deleted()).toEqual([requests[0].input.Key]);
  });

  it.each([
    ["a bare key", "resumes/verifica-marco.pdf"],
    ["a key with a leading slash", "/resumes/verifica-marco.pdf"],
    ["an address with the bucket name", `${FILES}/bucket/resumes/verifica-marco.pdf`],
    ["an address with a double slash", `${FILES}//resumes/verifica-marco.pdf`],
  ])("deletes by %s", async (_, address) => {
    vi.stubEnv("R2_BUCKET_NAME", "bucket");
    await deleteResumeFromR2(address);
    expect(deleted()).toEqual(["resumes/verifica-marco.pdf"]);
  });

  it.each([
    `${FILES}/exercises/codebase/1/app.zip`,
    `${FILES}/resumes/../exercises/codebase/1/app.zip`,
    "",
  ])("leaves a file of another folder alone: %s", async (address) => {
    await deleteResumeFromR2(address);
    expect(requests).toEqual([]);
  });
});

describe("deleteCodebaseArchiveFromR2", () => {
  it("deletes the archive an upload stored", async () => {
    const { url } = await uploadCodebaseArchiveToR2(
      new File([new Uint8Array([0x50, 0x4b, 3, 4])], "app.zip"),
    );

    await deleteCodebaseArchiveFromR2(url);

    expect(deleted()).toEqual([requests[0].input.Key]);
  });

  it.each([
    ["a resume", `${FILES}/resumes/cand-1/1.pdf`],
    ["a resume behind the archive folder", `${FILES}/exercises/codebase/../../resumes/cand-1/1.pdf`],
    ["an archive under an altered address", `${FILES}/exercises/codebase/1/app.zip?x`],
    ["an archive of another host", "https://other.example/exercises/codebase/1/app.zip"],
    ["a bare key", "exercises/codebase/1/app.zip"],
  ])("leaves alone %s", async (_, address) => {
    await deleteCodebaseArchiveFromR2(address);
    expect(requests).toEqual([]);
  });
});
