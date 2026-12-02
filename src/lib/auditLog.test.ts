import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auditEntriesSample, auditVerifyOk } from "../test/auditFixtures";
import { AdminApi } from "./api";

let calls: { path: string; query: URLSearchParams }[];
let reply: unknown;

beforeEach(() => {
  calls = [];
  vi.spyOn(AdminApi.prototype as unknown as { auth: () => Promise<string> }, "auth").mockResolvedValue("Nostr test");
  localStorage.setItem("lnvps_admin_server_config", JSON.stringify({ currentServer: "http://api.test" }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      calls.push({ path: url.pathname, query: url.searchParams });
      return new Response(JSON.stringify(reply), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("audit log api", () => {
  it("carries the filters in the query string", async () => {
    reply = auditEntriesSample;
    const page = await new AdminApi().getAuditLog({
      action: "vm.delete",
      target_type: "vm",
      target_id: "777",
      actor_type: "user",
      actor_id: 42,
      since: 100,
      until: 200,
      limit: 50,
      offset: 50,
    });
    expect(page.total).toBe(2);
    expect(calls[0].path).toBe("/api/admin/v1/audit-log");
    expect(Object.fromEntries(calls[0].query)).toEqual({
      action: "vm.delete",
      target_type: "vm",
      target_id: "777",
      actor_type: "user",
      actor_id: "42",
      since: "100",
      until: "200",
      limit: "50",
      offset: "50",
    });
  });

  it("returns the verify result", async () => {
    reply = auditVerifyOk;
    const result = await new AdminApi().verifyAuditLog();
    expect(calls[0].path).toBe("/api/admin/v1/audit-log/verify");
    expect(result.ok).toBe(true);
    expect(result.entries).toBe(2);
  });
});
