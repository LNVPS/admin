import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminApi } from "../lib/api";
import { auditEmptySample, auditEntriesSample, auditVerifyBroken, auditVerifyOk } from "../test/auditFixtures";
import { AuditLogPage } from "./AuditLogPage";

interface Call {
  path: string;
  query: URLSearchParams;
}

let calls: Call[];
let entries: unknown;
let verify: unknown;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  calls = [];
  entries = auditEntriesSample;
  verify = auditVerifyOk;
  vi.spyOn(AdminApi.prototype as unknown as { auth: () => Promise<string> }, "auth").mockResolvedValue("Nostr test");
  localStorage.setItem("lnvps_admin_server_config", JSON.stringify({ currentServer: "http://api.test" }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      calls.push({ path: url.pathname, query: url.searchParams });
      if (url.pathname === "/api/admin/v1/audit-log/verify") return json(200, verify);
      if (url.pathname === "/api/admin/v1/audit-log") return json(200, entries);
      return json(404, { error: "unexpected" });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AuditLogPage />
    </MemoryRouter>,
  );
}

function lastListCall() {
  return [...calls].reverse().find((c) => c.path === "/api/admin/v1/audit-log");
}

describe("AuditLogPage", () => {
  it("renders the entries from the API and no sample data", async () => {
    renderPage();
    await screen.findByText("vm.delete");
    expect(screen.queryByText(/vm-123/)).toBeNull();
    const row = screen.getByText("vm.delete").closest("tr") as HTMLElement;
    expect(within(row).getByText("req-abc-1")).toBeTruthy();
    expect(within(row).getByText("state running")).toBeTruthy();
    expect(within(row).getByRole("link", { name: /42/ }).getAttribute("href")).toBe("/users/42");
    expect(screen.getByText("host.update")).toBeTruthy();
  });

  it("sends the filters to the API", async () => {
    renderPage();
    await screen.findByText("vm.delete");
    fireEvent.change(screen.getByLabelText("Action"), { target: { value: "vm.delete" } });
    fireEvent.change(screen.getByLabelText("Target type"), { target: { value: "vm" } });
    fireEvent.change(screen.getByLabelText("Target ID"), { target: { value: "777" } });
    fireEvent.change(screen.getByLabelText("Actor ID"), { target: { value: "42" } });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2025-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2025-01-02" } });
    await waitFor(() => {
      const q = lastListCall()?.query;
      expect(q?.get("action")).toBe("vm.delete");
      expect(q?.get("target_type")).toBe("vm");
      expect(q?.get("target_id")).toBe("777");
      expect(q?.get("actor_id")).toBe("42");
      expect(q?.get("since")).toBe(String(Date.UTC(2025, 0, 1) / 1000));
      expect(q?.get("until")).toBe(String(Date.UTC(2025, 0, 2) / 1000 + 86399));
    });
  });

  it("shows the head hash when the chain verifies", async () => {
    renderPage();
    await screen.findByText("vm.delete");
    fireEvent.click(screen.getByRole("button", { name: "Verify chain" }));
    await screen.findByText(/bbccdd/);
    expect(screen.getByText(/2 entries/)).toBeTruthy();
  });

  it("shows the error when the chain does not verify", async () => {
    verify = auditVerifyBroken;
    renderPage();
    await screen.findByText("vm.delete");
    fireEvent.click(screen.getByRole("button", { name: "Verify chain" }));
    await screen.findByText(/hash mismatch at entry 12/);
  });

  it("shows the empty state when there are no entries", async () => {
    entries = auditEmptySample;
    renderPage();
    await screen.findByText("No audit log entries");
  });

  it("shows the error state when the request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(500, { error: "boom" })),
    );
    renderPage();
    await screen.findByText(/boom/);
  });
});
