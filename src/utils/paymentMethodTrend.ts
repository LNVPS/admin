import type { PaymentMethodTrendPeriod } from "../lib/api";

export interface TrendChartRow {
  id: string;
  period: string;
  total: number;
  [key: string]: string | number;
}

const METHOD_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"];

export function trendMethods(periods: PaymentMethodTrendPeriod[]): string[] {
  const names = new Set<string>();
  for (const period of periods) {
    for (const method of period.methods) names.add(method.payment_method);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

export function methodColor(method: string, methods: string[]): string {
  const index = methods.indexOf(method);
  return METHOD_COLORS[(index < 0 ? 0 : index) % METHOD_COLORS.length];
}

export function periodLabel(period: PaymentMethodTrendPeriod): string {
  return period.period_start.slice(0, 10);
}

export function trendRows(periods: PaymentMethodTrendPeriod[]): TrendChartRow[] {
  const methods = trendMethods(periods);
  return periods.map((period) => {
    const row: TrendChartRow = { id: period.period_start, period: periodLabel(period), total: period.total_net_base };
    for (const name of methods) {
      row[name] = period.methods.find((m) => m.payment_method === name)?.net_base ?? 0;
    }
    for (const name of methods) {
      row[`count:${name}`] = period.methods.find((m) => m.payment_method === name)?.payment_count ?? 0;
    }
    return row;
  });
}

export function trendCsv(periods: PaymentMethodTrendPeriod[]): string {
  const methods = trendMethods(periods);
  const rows = trendRows(periods);
  const header = ["Period", ...methods, "Total"];
  const lines = rows.map((row) => [row.period, ...methods.map((m) => row[m]), row.total]);
  return [header, ...lines].map((cells) => cells.map((cell) => `"${cell}"`).join(",")).join("\n");
}
