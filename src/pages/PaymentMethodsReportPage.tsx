import { ArrowDownTrayIcon, ArrowPathIcon, CreditCardIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Table } from "../components/Table";
import { useAdminApi } from "../hooks/useAdminApi";
import { useStableCallback } from "../hooks/useStableCallback";
import type { AdminCompanyInfo, PaymentMethodTrendReportData } from "../lib/api";
import { formatCurrency, signedAmountClass } from "../utils/currency";
import { methodColor, type TrendChartRow, trendCsv, trendMethods, trendRows } from "../utils/paymentMethodTrend";

const INTERVALS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
] as const;

type Interval = (typeof INTERVALS)[number]["value"];
type ChartMode = "lines" | "stacked";

const INPUT_CLASS =
  "w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none";

export function PaymentMethodsReportPage() {
  const uid = useId();
  const api = useAdminApi();
  const [reportData, setReportData] = useState<PaymentMethodTrendReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<AdminCompanyInfo[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 12);
    return date.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [interval, setInterval] = useState<Interval>("monthly");
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [mode, setMode] = useState<ChartMode>("lines");

  const loadCompanies = useStableCallback(async () => {
    try {
      setCompaniesLoading(true);
      const result = await api.getCompanies({ limit: 100 });
      setCompanies(result.data);
      if (result.data.length > 0 && companyId === null) {
        setCompanyId(result.data[0].id);
      }
    } catch (err) {
      console.error("Failed to load companies:", err);
    } finally {
      setCompaniesLoading(false);
    }
  });

  const loadReport = useStableCallback(async () => {
    if (!companyId) {
      setError("Please select a company");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const data = await api.getPaymentMethodTrendReport({
        start_date: startDate,
        end_date: endDate,
        company_id: companyId,
        interval,
      });
      setReportData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payment method trend");
    } finally {
      setLoading(false);
    }
  });

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const filterKey = `${startDate}|${endDate}|${interval}`;

  useEffect(() => {
    if (companyId && !companiesLoading && filterKey) {
      loadReport();
    }
  }, [companyId, companiesLoading, filterKey, loadReport]);

  const periods = reportData?.periods ?? [];
  const baseCurrency = reportData?.base_currency ?? "";
  const methods = trendMethods(periods);
  const rows = trendRows(periods);

  const exportCsv = () => {
    if (!reportData) return;
    const blob = new Blob([trendCsv(periods)], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.setAttribute("href", URL.createObjectURL(blob));
    link.setAttribute("download", `payment-methods-${startDate}-to-${endDate}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns = [
    { header: "Period", key: "period" },
    ...methods.map((name) => ({
      header: name,
      key: name,
      render: (row: TrendChartRow) => (
        <span className={signedAmountClass(Number(row[name]), "text-gray-200")}>
          {formatCurrency(Number(row[name]), baseCurrency)}
        </span>
      ),
    })),
    {
      header: `Total (${baseCurrency})`,
      key: "total",
      render: (row: TrendChartRow) => (
        <span className={signedAmountClass(row.total, "text-blue-400 font-semibold")}>
          {formatCurrency(row.total, baseCurrency)}
        </span>
      ),
    },
  ];

  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
      <XAxis dataKey="period" stroke="#9CA3AF" fontSize={12} />
      <YAxis
        stroke="#9CA3AF"
        fontSize={12}
        width={80}
        tickFormatter={(value) => formatCurrency(value, baseCurrency, 0, 0)}
      />
      <Tooltip
        contentStyle={{
          backgroundColor: "#1F2937",
          border: "1px solid #374151",
          borderRadius: "6px",
          color: "#F9FAFB",
        }}
        formatter={(value: number, name: string, item: { payload?: TrendChartRow }) => {
          const count = item.payload?.[`count:${name}`] ?? 0;
          return [`${formatCurrency(value, baseCurrency)} (${count} payments)`, name];
        }}
      />
      <Legend />
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCardIcon className="h-8 w-8 text-blue-500" />
          <h1 className="text-2xl font-bold text-white">Payment Methods Trend</h1>
        </div>
        <div className="flex gap-2">
          <Button onClick={loadReport} variant="secondary" size="sm" disabled={loading || !companyId}>
            <ArrowPathIcon className="h-4 w-4" />
          </Button>
          {reportData && periods.length > 0 && (
            <Button onClick={exportCsv} variant="secondary" size="sm" className="flex items-center gap-2">
              <ArrowDownTrayIcon className="h-4 w-4" />
              Export CSV
            </Button>
          )}
        </div>
      </div>

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor={`${uid}-start`} className="block text-sm font-medium text-gray-300 mb-1">
              Start Date
            </label>
            <input
              id={`${uid}-start`}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-end`} className="block text-sm font-medium text-gray-300 mb-1">
              End Date
            </label>
            <input
              id={`${uid}-end`}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-interval`} className="block text-sm font-medium text-gray-300 mb-1">
              Interval
            </label>
            <select
              id={`${uid}-interval`}
              value={interval}
              onChange={(e) => setInterval(e.target.value as Interval)}
              className={INPUT_CLASS}
            >
              {INTERVALS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-company`} className="block text-sm font-medium text-gray-300 mb-1">
              Company
            </label>
            <select
              id={`${uid}-company`}
              value={companyId || ""}
              onChange={(e) => setCompanyId(e.target.value ? parseInt(e.target.value, 10) : null)}
              className={INPUT_CLASS}
              disabled={companiesLoading}
            >
              <option value="">Select company</option>
              {companies.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {error && (
        <Card>
          <div className="flex items-center gap-2 text-red-400">
            <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        </Card>
      )}

      {reportData && periods.length === 0 && !error && (
        <Card>
          <p className="text-gray-400 text-center py-8">No payments in this date range.</p>
        </Card>
      )}

      {reportData && periods.length > 0 && (
        <>
          <p className="text-sm text-gray-300">
            All amounts are in the base currency <span className="font-semibold text-white">{baseCurrency}</span>, net
            of tax, with refunds subtracted.
          </p>
          <Card title={`Net by payment method (${baseCurrency})`}>
            <div className="flex gap-2 mb-3">
              <Button
                size="sm"
                variant={mode === "lines" ? "primary" : "secondary"}
                onClick={() => setMode("lines")}
                aria-pressed={mode === "lines"}
              >
                Lines
              </Button>
              <Button
                size="sm"
                variant={mode === "stacked" ? "primary" : "secondary"}
                onClick={() => setMode("stacked")}
                aria-pressed={mode === "stacked"}
              >
                Stacked
              </Button>
            </div>
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {mode === "lines" ? (
                  <LineChart data={rows}>
                    {axes}
                    {methods.map((name) => (
                      <Line
                        key={name}
                        type="monotone"
                        dataKey={name}
                        stroke={methodColor(name, methods)}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    ))}
                  </LineChart>
                ) : (
                  <AreaChart data={rows}>
                    {axes}
                    {methods.map((name) => (
                      <Area
                        key={name}
                        type="monotone"
                        dataKey={name}
                        stackId="methods"
                        stroke={methodColor(name, methods)}
                        fill={methodColor(name, methods)}
                        fillOpacity={0.5}
                      />
                    ))}
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Periods">
            <div className="overflow-x-auto">
              <Table columns={columns} data={rows} />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
