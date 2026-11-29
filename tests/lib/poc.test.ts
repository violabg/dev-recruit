import { POC_USER_COOKIE, isPocMode } from "@/lib/poc";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  delete process.env.POC_MODE;
});

describe("isPocMode", () => {
  it("is on for the exact string 'true'", () => {
    vi.stubEnv("POC_MODE", "true");

    expect(isPocMode()).toBe(true);
  });

  it("is off for 'false'", () => {
    vi.stubEnv("POC_MODE", "false");

    expect(isPocMode()).toBe(false);
  });

  it("is off for any other value", () => {
    vi.stubEnv("POC_MODE", "TRUE");
    expect(isPocMode()).toBe(false);

    vi.stubEnv("POC_MODE", "1");
    expect(isPocMode()).toBe(false);

    vi.stubEnv("POC_MODE", "");
    expect(isPocMode()).toBe(false);
  });

  it("is off when the variable is not set", () => {
    delete process.env.POC_MODE;

    expect(isPocMode()).toBe(false);
  });
});

describe("POC_USER_COOKIE", () => {
  it("names the cookie of the chosen user", () => {
    expect(POC_USER_COOKIE).toBe("dr-poc-user");
  });
});
