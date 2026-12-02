import { describe, expect, it, vi } from "vitest";
import type { EnhancedError } from "./errorHandler";

vi.mock("./errorHandler", () => ({ handleApiError: vi.fn() }));
vi.mock("./login", () => ({ LoginState: { getSigner: () => undefined } }));

import { AdminApi } from "./api";

async function failWith(status: number, body: string): Promise<EnhancedError> {
  const api = new AdminApi("http://localhost");
  const handle = (api as unknown as { handleResponse: (rsp: Response) => Promise<unknown> }).handleResponse.bind(api);
  const rsp = new Response(body, { status, statusText: "Err" });
  try {
    await handle(rsp);
  } catch (e) {
    return e as EnhancedError;
  }
  throw new Error("expected failure");
}

describe("AdminApi.handleResponse errors", () => {
  it("keeps errorCode and errorReason from a nested error body", async () => {
    const err = await failWith(
      403,
      JSON.stringify({ error: { code: 403, reason: "Forbidden", description: "no access" } }),
    );
    expect(err.message).toBe("no access");
    expect(err.errorCode).toBe(403);
    expect(err.errorReason).toBe("Forbidden");
  });

  it("sets errorCode from the status for a flat error body", async () => {
    const err = await failWith(500, JSON.stringify({ error: "boom" }));
    expect(err.message).toBe("boom");
    expect(err.errorCode).toBe(500);
  });

  it("flags html error pages", async () => {
    const err = await failWith(502, "<!DOCTYPE html><html></html>");
    expect(err.errorCode).toBe(502);
    expect(err.isHtmlError).toBe(true);
  });

  it("keeps a plain text body in the message", async () => {
    const err = await failWith(400, "bad thing");
    expect(err.message).toBe("HTTP 400: bad thing");
    expect(err.errorCode).toBe(400);
  });
});
