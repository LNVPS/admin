import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminApi } from "../lib/api";
import { OssReportPage } from "./OssReportPage";
import { ProfitLossReportPage } from "./ProfitLossReportPage";
import { ReferralsReportPage } from "./ReferralsReportPage";
import { RenewalsReportPage } from "./RenewalsReportPage";
import { SalesReportPage } from "./SalesReportPage";

const company = { id: 7, name: "Acme", base_currency: "USD" };
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

function mount(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

beforeEach(() => {
  vi.spyOn(AdminApi.prototype as unknown as { auth: () => Promise<string> }, "auth").mockResolvedValue("Nostr test");
  vi.spyOn(AdminApi.prototype, "getCompanies").mockResolvedValue({
    data: [company],
    total: 1,
    limit: 100,
    offset: 0,
  } as never);
  vi.spyOn(AdminApi.prototype, "getRegions").mockResolvedValue({ data: [], total: 0, limit: 100, offset: 0 } as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("report page fetch counts", () => {
  it("OssReportPage fetches the report once on mount", async () => {
    const spy = vi
      .spyOn(AdminApi.prototype, "getOssReport")
      .mockResolvedValue({ rows: [], start_date: "", end_date: "" } as never);
    mount(<OssReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("ProfitLossReportPage fetches once after the default company loads", async () => {
    const spy = vi
      .spyOn(AdminApi.prototype, "getProfitLossReport")
      .mockResolvedValue({ periods: [], currency: "USD" } as never);
    mount(<ProfitLossReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toMatchObject({ company_id: 7 });
  });

  it("RenewalsReportPage fetches once after the default company loads", async () => {
    const spy = vi
      .spyOn(AdminApi.prototype, "getRenewalsReport")
      .mockResolvedValue({ periods: [], cohorts: [] } as never);
    mount(<RenewalsReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("SalesReportPage loads companies once and fetches the report once", async () => {
    const spy = vi.spyOn(AdminApi.prototype, "getTimeSeriesReport").mockResolvedValue({ payments: [] } as never);
    mount(<SalesReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(AdminApi.prototype.getCompanies).toHaveBeenCalledTimes(1);
  });

  it("ReferralsReportPage loads companies once and fetches the report once", async () => {
    const spy = vi
      .spyOn(AdminApi.prototype, "getReferralUsageTimeSeriesReport")
      .mockResolvedValue({ referrals: [] } as never);
    mount(<ReferralsReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(AdminApi.prototype.getCompanies).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Failed/)).toBeNull();
  });
});
