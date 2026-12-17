import { describe, expect, it } from "vitest";
import type { PaymentMethodTrendPeriod } from "../lib/api";
import fixture from "../test/fixtures/paymentMethodTrend.json";
import { formatCurrency } from "./currency";
import { methodColor, trendCsv, trendMethods, trendRows } from "./paymentMethodTrend";

const method = (payment_method: string, net_base: number, payment_count = 1) => ({
  payment_method,
  payment_count,
  net_base,
  tax_base: 0,
  gross_base: net_base,
});

const periods: PaymentMethodTrendPeriod[] = [
  {
    period_start: "2025-01-01T00:00:00Z",
    period_end: "2025-02-01T00:00:00Z",
    methods: [method("lightning", 1000, 3), method("revolut", 500)],
    total_net_base: 1500,
  },
  {
    period_start: "2025-02-01T00:00:00Z",
    period_end: "2025-03-01T00:00:00Z",
    methods: [method("paypal", -250)],
    total_net_base: -250,
  },
];

describe("payment method trend reshaping", () => {
  it("lists every method seen in any period, sorted", () => {
    expect(trendMethods(periods)).toEqual(["lightning", "paypal", "revolut"]);
  });

  it("turns periods into chart rows with a missing method as zero", () => {
    const rows = trendRows(periods);
    expect(rows[0]).toMatchObject({ period: "2025-01-01", lightning: 1000, paypal: 0, revolut: 500, total: 1500 });
    expect(rows[1]).toMatchObject({ lightning: 0, paypal: -250, revolut: 0, total: -250 });
    expect(rows[0]["count:lightning"]).toBe(3);
    expect(rows[1]["count:lightning"]).toBe(0);
  });

  it("keeps refunds as negative values", () => {
    expect(trendRows(periods)[1].paypal).toBeLessThan(0);
  });

  it("gives each method a stable colour", () => {
    const names = trendMethods(periods);
    expect(methodColor("paypal", names)).toBe(methodColor("paypal", names));
    expect(methodColor("paypal", names)).not.toBe(methodColor("lightning", names));
  });

  it("exports a csv with a column per method and a total", () => {
    const lines = trendCsv(periods).split("\n");
    expect(lines[0]).toBe('"Period","lightning","paypal","revolut","Total"');
    expect(lines[2]).toBe('"2025-02-01","0","-250","0","-250"');
  });

  it("reshapes the shared fixture with a refund-only period going negative", () => {
    const rows = trendRows(fixture.periods);
    expect(trendMethods(fixture.periods)).toEqual(["lightning", "paypal", "revolut"]);
    expect(rows[2]).toMatchObject({ lightning: 0, revolut: 0, paypal: -4500, total: -4500 });
  });

  it("formats a negative base currency amount", () => {
    expect(formatCurrency(-250, "USD")).toBe("-$2.50");
  });
});
