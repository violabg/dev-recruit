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
  extractKeyFromResumeUrl,
  resumePublicUrl,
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

describe("extractKeyFromResumeUrl", () => {
  it("extracts the key from a public URL", () => {
    expect(extractKeyFromResumeUrl(`${FILES}/resumes/cand1/cv.pdf`)).toBe(
      "resumes/cand1/cv.pdf",
    );
  });

  it("returns a bare key unchanged", () => {
    expect(extractKeyFromResumeUrl("resumes/verifica-marco.pdf")).toBe(
      "resumes/verifica-marco.pdf",
    );
  });
});
