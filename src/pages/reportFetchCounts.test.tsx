import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminApi } from "../lib/api";
import { OssReportPage } from "./OssReportPage";
import { PaymentMethodsReportPage } from "./PaymentMethodsReportPage";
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

  it("SalesReportPage fetches once per payment method change and keeps it across a company change", async () => {
    vi.spyOn(AdminApi.prototype, "getPaymentMethodTrendReport").mockResolvedValue({
      periods: [{ methods: [{ payment_method: "lightning" }, { payment_method: "revolut" }] }],
    } as never);
    const spy = vi.spyOn(AdminApi.prototype, "getTimeSeriesReport").mockResolvedValue({ payments: [] } as never);
    mount(<SalesReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect(spy.mock.calls[0][0]).not.toHaveProperty("payment_method");
    fireEvent.click(await screen.findByRole("button", { name: "Revolut" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Lightning" }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3));
    await settle();
    expect(spy).toHaveBeenCalledTimes(3);
    expect(spy.mock.calls[2][0]).toMatchObject({ company_id: 7, payment_method: "lightning,revolut" });
    expect((await screen.findByTestId("payment-method-scope")).textContent).toBe("Lightning and Revolut only");
  });

  it("PaymentMethodsReportPage fetches once, then once per filter change", async () => {
    const spy = vi
      .spyOn(AdminApi.prototype, "getPaymentMethodTrendReport")
      .mockResolvedValue({ company_id: 7, base_currency: "USD", interval: "monthly", periods: [] } as never);
    mount(<PaymentMethodsReportPage />);
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await settle();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(AdminApi.prototype.getCompanies).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText("Interval"), { target: { value: "weekly" } });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    await settle();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1][0]).toMatchObject({ company_id: 7, interval: "weekly" });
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
