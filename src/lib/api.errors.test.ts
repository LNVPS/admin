import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminApi } from "./api";
import type { EnhancedError } from "./errorHandler";

function respond(body: string, status: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status })),
  );
}

async function failure(): Promise<EnhancedError> {
  try {
    await new AdminApi("http://api.test").getUsers();
  } catch (e) {
    return e as EnhancedError;
  }
  throw new Error("expected rejection");
}

beforeEach(() => {
  vi.spyOn(AdminApi.prototype as unknown as { auth: () => Promise<string> }, "auth").mockResolvedValue("Nostr test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AdminApi error classification", () => {
  it("nested JSON error sets errorCode, errorReason and description", async () => {
    respond(JSON.stringify({ error: { code: 403, reason: "Forbidden", description: "no access" } }), 403);
    const e = await failure();
    expect(e.message).toBe("no access");
    expect(e.errorCode).toBe(403);
    expect(e.errorReason).toBe("Forbidden");
    expect(e.isHtmlError).toBeUndefined();
  });

  it("nested JSON error without description uses reason", async () => {
    respond(JSON.stringify({ error: { code: 401, reason: "Unauthorized" } }), 401);
    const e = await failure();
    expect(e.message).toBe("Unauthorized");
    expect(e.errorCode).toBe(401);
  });

  it("simple JSON error uses status as errorCode", async () => {
    respond(JSON.stringify({ error: "bad thing" }), 422);
    const e = await failure();
    expect(e.message).toBe("bad thing");
    expect(e.errorCode).toBe(422);
  });

  it("HTML body sets isHtmlError with status message", async () => {
    respond("<!DOCTYPE html><html><body>nginx</body></html>", 502);
    const e = await failure();
    expect(e.isHtmlError).toBe(true);
    expect(e.errorCode).toBe(502);
    expect(e.message).toContain("Bad gateway");
  });

  it("HTML 403 maps to a forbidden message", async () => {
    respond("<html></html>", 403);
    const e = await failure();
    expect(e.isHtmlError).toBe(true);
    expect(e.message).toContain("forbidden");
  });

  it("non JSON 403 text sets errorCode 403 and keeps the body", async () => {
    respond("Forbidden by policy", 403);
    const e = await failure();
    expect(e.errorCode).toBe(403);
    expect(e.isHtmlError).toBeUndefined();
    expect(e.message).toBe("HTTP 403: Forbidden by policy");
  });

  it("long plain text bodies are truncated", async () => {
    respond("x".repeat(600), 500);
    const e = await failure();
    expect(e.message.length).toBeLessThan(530);
  });
});
