import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  CalendarIcon,
  ChartBarIcon,
  CurrencyDollarIcon,
  DocumentChartBarIcon,
  DocumentDuplicateIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { PaymentMethodFilter } from "../components/PaymentMethodFilter";
import { Table } from "../components/Table";
import { useAdminApi } from "../hooks/useAdminApi";
import { usePaymentMethodOptions } from "../hooks/usePaymentMethodOptions";
import { useStableCallback } from "../hooks/useStableCallback";
import type { AdminCompanyInfo, TimeSeriesPayment, TimeSeriesReportData } from "../lib/api";
import { isRefundPayment, paymentSign } from "../lib/api";
import { formatCurrency, signedAmountClass } from "../utils/currency";
import { csvFileSuffix, describePaymentMethodFilter, paymentMethodParam } from "../utils/paymentMethodFilter";

const INTERVALS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
] as const;

type Interval = (typeof INTERVALS)[number]["value"];

interface PeriodTotal {
  period: string;
  payment_count: number;
  currency: string;
  net_total_base: number;
  tax_total_base: number;
  gross_total_base: number;
}

type PeriodTotalRow = PeriodTotal & { id: string };

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "CHF", "AUD", "JPY", "BTC"];

/** A payment row as the table receives it: the feed row plus the table's own index key. */
type PaymentRow = Omit<TimeSeriesPayment, "id"> & { id: number };

export function SalesReportPage() {
  const uid = useId();
  const [reportData, setReportData] = useState<TimeSeriesReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<AdminCompanyInfo[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [copySuccess, setCopySuccess] = useState(false);

  // Form state
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    date.setMonth(date.getMonth() - 12); // Default to last 12 months
    return date.toISOString().split("T")[0];
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split("T")[0];
  });
  const [interval, setInterval] = useState<Interval>("monthly");
  const [companyId, setCompanyId] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string>("");
  const [regionId, setRegionId] = useState<number | null>(null);
  const [hostId, setHostId] = useState<number | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([]);
  const paymentMethodOptions = usePaymentMethodOptions(companyId, startDate, endDate);
  const paymentMethodKey = paymentMethodParam(paymentMethods) ?? "";

  const api = useAdminApi();

  const loadCompanies = useStableCallback(async () => {
    try {
      setCompaniesLoading(true);
      const result = await api.getCompanies({ limit: 100 });
      setCompanies(result.data);

      // Set first company as default if available
      if (result.data.length > 0 && companyId === null) {
        setCompanyId(result.data[0].id);
      }
    } catch (err) {
      console.error("Failed to load companies:", err);
    } finally {
      setCompaniesLoading(false);
    }
  });

  const loadTimeSeriesData = useStableCallback(async () => {
    if (!companyId) {
      setError("Please select a company");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const params = {
        start_date: startDate,
        end_date: endDate,
        company_id: companyId,
        ...(currency && { currency }),
        ...(paymentMethodKey && { payment_method: paymentMethodKey }),
      };

      const data = await api.getTimeSeriesReport(params);
      setReportData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load time-series data");
    } finally {
      setLoading(false);
    }
  });

  // Extract unique regions from payment data
  const availableRegions = reportData
    ? Array.from(
        new Map(reportData.payments.map((p) => [p.region_id, { id: p.region_id, name: p.region_name }])).values(),
      ).sort((a, b) => a.name.localeCompare(b.name))
    : [];

  // Extract unique hosts from payment data, filtered by selected region
  const availableHosts = reportData
    ? Array.from(
        new Map(
          reportData.payments
            .filter((p) => !regionId || p.region_id === regionId)
            .map((p) => [p.host_id, { id: p.host_id, name: p.host_name, region_id: p.region_id }]),
        ).values(),
      ).sort((a, b) => a.name.localeCompare(b.name))
    : [];

  // Filter payments based on selected region and host
  const filteredPayments = reportData
    ? reportData.payments.filter((p) => {
        if (regionId && p.region_id !== regionId) return false;
        if (hostId && p.host_id !== hostId) return false;
        return true;
      })
    : [];

  // Reset host filter when region changes (if selected host is not in new region)
  useEffect(() => {
    if (hostId && regionId) {
      const hostInRegion = availableHosts.some((h) => h.id === hostId);
      if (!hostInRegion) {
        setHostId(null);
      }
    }
  }, [regionId, availableHosts, hostId]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  // Load data when company changes
  // biome-ignore lint/correctness/useExhaustiveDependencies: paymentMethodKey refetches on filter change
  useEffect(() => {
    if (companyId && !companiesLoading) {
      loadTimeSeriesData();
    }
  }, [companyId, companiesLoading, paymentMethodKey, loadTimeSeriesData]);

  const baseCurrency = reportData?.payments[0]?.company_base_currency || "USD";

  const calculateTotalsByPeriod = () => {
    if (!reportData || filteredPayments.length === 0) return [];

    const periodTotals = new Map<string, PeriodTotal>();

    filteredPayments.forEach((payment) => {
      // Generate period key based on interval and created date
      let period = "";
      const date = new Date(payment.created);

      switch (interval) {
        case "daily":
          period = date.toISOString().split("T")[0];
          break;
        case "weekly": {
          const monday = new Date(date);
          monday.setDate(date.getDate() - date.getDay() + 1);
          period = monday.toISOString().split("T")[0];
          break;
        }
        case "monthly":
          period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
          break;
        case "quarterly": {
          const quarter = Math.floor(date.getMonth() / 3) + 1;
          period = `${date.getFullYear()}-Q${quarter}`;
          break;
        }
        case "yearly":
          period = date.getFullYear().toString();
          break;
      }

      let total = periodTotals.get(period);
      if (!total) {
        total = {
          period,
          payment_count: 0,
          currency: baseCurrency,
          net_total_base: 0,
          tax_total_base: 0,
          gross_total_base: 0,
        };
        periodTotals.set(period, total);
      }
      total.payment_count += 1;

      // Convert payment amounts to base currency smallest units (cents for fiat, millisats for BTC).
      // amount/tax are already in smallest units of payment currency.
      // rate is the exchange rate to base currency (e.g. 1.0 for same currency, 58000 for BTC→EUR).
      // For BTC (millisats → base fiat cents): (millisats * rate) / 1e9
      // For fiat (cents * fiat/fiat rate): cents * rate (stays as cents of base currency)
      let netAmount: number;
      let taxAmount: number;
      if (payment.currency === "BTC") {
        netAmount = Math.round((payment.amount * payment.rate) / 1e9);
        taxAmount = Math.round((payment.tax * payment.rate) / 1e9);
      } else {
        netAmount = Math.round(payment.amount * payment.rate);
        taxAmount = Math.round(payment.tax * payment.rate);
      }

      // Amounts on a payment row are unsigned magnitudes — the direction lives in
      // `payment_type` (api#193). This feed is raw rows aggregated client-side, so
      // adding a refund here would count money we returned as money we took.
      const sign = paymentSign(payment.payment_type);
      total.net_total_base += sign * netAmount;
      total.tax_total_base += sign * taxAmount;
      total.gross_total_base += sign * (netAmount + taxAmount);
    });

    return Array.from(periodTotals.values())
      .map((total) => ({
        ...total,
        id: total.period,
      }))
      .sort((a, b) => a.period.localeCompare(b.period));
  };

  const prepareChartData = () => {
    const periodTotals = calculateTotalsByPeriod();
    return periodTotals.map((period) => ({
      period: period.period,
      total: period.gross_total_base,
    }));
  };

  const generateSalesReportFormat = () => {
    if (!reportData || filteredPayments.length === 0) return null;

    const baseCurrency = reportData.payments[0]?.company_base_currency || "USD";

    // Calculate exchange rates from the payment data
    const exchangeRates: Record<string, number> = {};
    filteredPayments.forEach((payment) => {
      if (payment.currency !== baseCurrency && !exchangeRates[`${payment.currency}_${baseCurrency}`]) {
        exchangeRates[`${payment.currency}_${baseCurrency}`] = payment.rate;
      }
    });

    // Group payments by currency and create items (accumulate in smallest units, convert for output)
    const currencyTotals: Record<string, { net: number; tax: number }> = {};

    filteredPayments.forEach((payment) => {
      if (!currencyTotals[payment.currency]) {
        currencyTotals[payment.currency] = { net: 0, tax: 0 };
      }

      // Signed for the same reason as the period totals: a refund reduces what
      // was sold and what VAT was collected in this period.
      const sign = paymentSign(payment.payment_type);
      currencyTotals[payment.currency].net += sign * payment.amount;
      currencyTotals[payment.currency].tax += sign * payment.tax;
    });

    const items: Array<{
      description: string;
      currency: string;
      qty: number;
      rate: number;
      tax?: number;
    }> = [];

    Object.entries(currencyTotals).forEach(([currency, totals]) => {
      // Convert smallest units to human-readable amounts for the export format
      const divisor = currency === "BTC" ? 1e11 : 100;
      const netHuman = totals.net / divisor;
      const taxHuman = totals.tax / divisor;

      // Net of refunds, so a period that refunded more than it sold reports a
      // negative — `!== 0` rather than `> 0`, which would drop that line entirely.
      if (netHuman !== 0) {
        items.push({
          description: "LNVPS Sales",
          currency: currency,
          qty: 1,
          rate: netHuman,
        });
      }

      if (taxHuman !== 0) {
        items.push({
          description: "Tax Collected",
          currency: currency,
          qty: 1,
          rate: taxHuman,
        });
      }
    });

    return {
      date: endDate,
      exchange_rate: exchangeRates,
      items: items,
    };
  };

  const copyToClipboard = async () => {
    const salesReportData = generateSalesReportFormat();
    if (!salesReportData) return;

    try {
      await navigator.clipboard.writeText(JSON.stringify(salesReportData, null, 2));
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error("Failed to copy to clipboard:", err);
    }
  };

  const exportPaymentsToCSV = () => {
    if (!reportData || filteredPayments.length === 0) return;

    const csvHeaders = [
      "Period",
      "VM ID",
      "Created",
      "Type",
      "Amount (Main Unit)",
      "Currency",
      "Payment Method",
      "Tax (Main Unit)",
      "Is Paid",
      "Rate",
      "Refunded Payment",
      "Region",
      "Host",
    ];

    // Amounts are signed on export: a spreadsheet SUM() over this column has to
    // land on the same number the page reports, which means refunds subtract.
    const csvRows = filteredPayments.map((payment) => {
      const sign = paymentSign(payment.payment_type);
      const toMain = (v: number) =>
        payment.currency === "BTC" ? ((sign * v) / 1e11).toFixed(8) : ((sign * v) / 100).toFixed(2);
      return [
        payment.period,
        payment.vm_id,
        new Date(payment.created).toISOString(),
        payment.payment_type,
        toMain(payment.amount),
        payment.currency,
        payment.payment_method,
        toMain(payment.tax),
        payment.is_paid ? "Yes" : "No",
        payment.rate,
        payment.refunded_payment_id ?? "",
        payment.region_name,
        payment.host_name,
      ];
    });

    const csvContent = [csvHeaders, ...csvRows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `payments-${reportData.start_date}-to-${reportData.end_date}${csvFileSuffix(paymentMethods)}.csv`,
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const overviewColumns = [
    { header: "Period", key: "period" },
    {
      header: "Payments",
      key: "payment_count",
      render: (item: PeriodTotalRow) => <span className="text-blue-400">{item.payment_count.toLocaleString()}</span>,
    },
    { header: "Currency", key: "currency" },
    {
      header: `Net (${baseCurrency})`,
      key: "net_total_base",
      // Totals are signed: a period whose refunds outweigh its sales sums to a
      // negative, which must not render in the colour that means money in.
      render: (item: PeriodTotalRow) => {
        return (
          <span className={signedAmountClass(item.net_total_base, "text-green-400")}>
            {formatCurrency(item.net_total_base, baseCurrency)}
          </span>
        );
      },
    },
    {
      header: `Tax (${baseCurrency})`,
      key: "tax_total_base",
      render: (item: PeriodTotalRow) => {
        return (
          <span className={signedAmountClass(item.tax_total_base, "text-yellow-400")}>
            {formatCurrency(item.tax_total_base, baseCurrency)}
          </span>
        );
      },
    },
    {
      header: `Total (${baseCurrency})`,
      key: "gross_total_base",
      render: (item: PeriodTotalRow) => {
        return (
          <span className={signedAmountClass(item.gross_total_base, "text-blue-400 font-semibold")}>
            {formatCurrency(item.gross_total_base, baseCurrency)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <DocumentChartBarIcon className="h-8 w-8 text-blue-500" />
          <h1 className="text-2xl font-bold text-white">Sales Report</h1>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={loadTimeSeriesData}
            variant="secondary"
            size="sm"
            disabled={loading}
            className="flex items-center gap-2"
          >
            <ArrowPathIcon className="h-4 w-4" />
            Refresh
          </Button>
          {reportData && (
            <>
              <Button onClick={exportPaymentsToCSV} variant="secondary" size="sm" className="flex items-center gap-2">
                <ArrowDownTrayIcon className="h-4 w-4" />
                Export Payments CSV
              </Button>
              <Button onClick={copyToClipboard} variant="primary" size="sm" className="flex items-center gap-2">
                <DocumentDuplicateIcon className="h-4 w-4" />
                {copySuccess ? "Copied!" : "Copy Sales Format"}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filter Controls */}
      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor={`${uid}-1`} className="block text-sm font-medium text-gray-300 mb-1">
              Start Date
            </label>
            <input
              id={`${uid}-1`}
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${uid}-2`} className="block text-sm font-medium text-gray-300 mb-1">
              End Date
            </label>
            <input
              id={`${uid}-2`}
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor={`${uid}-3`} className="block text-sm font-medium text-gray-300 mb-1">
              Interval
            </label>
            <select
              id={`${uid}-3`}
              value={interval}
              onChange={(e) => setInterval(e.target.value as Interval)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
            >
              {INTERVALS.map((interval) => (
                <option key={interval.value} value={interval.value}>
                  {interval.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-4`} className="block text-sm font-medium text-gray-300 mb-1">
              Company
            </label>
            <select
              id={`${uid}-4`}
              value={companyId || ""}
              onChange={(e) => setCompanyId(e.target.value ? parseInt(e.target.value, 10) : null)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              disabled={companiesLoading}
            >
              {companiesLoading ? (
                <option value="">Loading companies...</option>
              ) : (
                <>
                  <option value="">Select Company</option>
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-5`} className="block text-sm font-medium text-gray-300 mb-1">
              Currency
            </label>
            <select
              id={`${uid}-5`}
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Currencies</option>
              {CURRENCIES.map((curr) => (
                <option key={curr} value={curr}>
                  {curr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-6`} className="block text-sm font-medium text-gray-300 mb-1">
              Region
            </label>
            <select
              id={`${uid}-6`}
              value={regionId || ""}
              onChange={(e) => setRegionId(e.target.value ? parseInt(e.target.value, 10) : null)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              disabled={!reportData}
            >
              <option value="">All Regions</option>
              {availableRegions.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-7`} className="block text-sm font-medium text-gray-300 mb-1">
              Host
            </label>
            <select
              id={`${uid}-7`}
              value={hostId || ""}
              onChange={(e) => setHostId(e.target.value ? parseInt(e.target.value, 10) : null)}
              className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
              disabled={!reportData}
            >
              <option value="">All Hosts</option>
              {availableHosts.map((host) => (
                <option key={host.id} value={host.id}>
                  {host.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <Button onClick={loadTimeSeriesData} variant="primary" className="w-full" disabled={loading || !companyId}>
              {loading ? "Loading..." : "Load Data"}
            </Button>
          </div>
        </div>
        <div className="mt-4">
          <PaymentMethodFilter options={paymentMethodOptions} selected={paymentMethods} onChange={setPaymentMethods} />
        </div>
      </Card>

      {/* Loading State */}
      {loading && (
        <Card>
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            <span className="ml-3 text-gray-300">Loading time-series data...</span>
          </div>
        </Card>
      )}

      {/* Error State */}
      {error && (
        <Card>
          <div className="flex items-center justify-center py-8 text-red-400">
            <ExclamationTriangleIcon className="h-8 w-8 mr-3" />
            <div>
              <div className="font-semibold">Failed to load data</div>
              <div className="text-sm text-red-300 mt-1">{error}</div>
              <Button onClick={loadTimeSeriesData} variant="secondary" size="sm" className="mt-3">
                Retry
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Data Display */}
      {reportData && !loading && !error && (
        <>
          {describePaymentMethodFilter(paymentMethods) && (
            <p className="text-sm font-medium text-blue-300" data-testid="payment-method-scope">
              {describePaymentMethodFilter(paymentMethods)}
            </p>
          )}
          {/* Summary Info */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">Company</p>
                  <p className="text-white font-semibold">
                    {companies.find((c) => c.id === companyId)?.name || "Unknown"}
                  </p>
                  <p className="text-blue-400 text-sm">
                    Base: {reportData.payments[0]?.company_base_currency || "USD"}
                  </p>
                </div>
                <ChartBarIcon className="h-8 w-8 text-blue-500" />
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">Total Periods</p>
                  <p className="text-white font-semibold">{calculateTotalsByPeriod().length}</p>
                  <p className="text-blue-400 text-sm">{interval}</p>
                </div>
                <CalendarIcon className="h-8 w-8 text-green-500" />
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">Total Payments</p>
                  <p className="text-white font-semibold">{filteredPayments.length.toLocaleString()}</p>
                  <p className="text-blue-400 text-sm">
                    {filteredPayments.length !== reportData.payments.length
                      ? `of ${reportData.payments.length} total`
                      : "Individual records"}
                  </p>
                </div>
                <CurrencyDollarIcon className="h-8 w-8 text-yellow-500" />
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-400 text-sm">Total Amount</p>
                  <p className="text-white font-semibold">
                    {(() => {
                      const baseCurrency = reportData.payments[0]?.company_base_currency || "USD";
                      const total = calculateTotalsByPeriod().reduce((sum, p) => sum + p.gross_total_base, 0);
                      return formatCurrency(total, baseCurrency);
                    })()}
                  </p>
                  <p className="text-blue-400 text-sm">{reportData.payments[0]?.company_base_currency || "USD"} Base</p>
                </div>
                <CurrencyDollarIcon className="h-8 w-8 text-purple-500" />
              </div>
            </Card>
          </div>

          {/* Revenue Chart */}
          <Card title={`Revenue Trend (${reportData.payments[0]?.company_base_currency || "USD"})`}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={prepareChartData()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="period" stroke="#9CA3AF" fontSize={12} />
                  <YAxis
                    stroke="#9CA3AF"
                    fontSize={12}
                    tickFormatter={(value) => {
                      return formatCurrency(value, baseCurrency);
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1F2937",
                      border: "1px solid #374151",
                      borderRadius: "6px",
                      color: "#F9FAFB",
                    }}
                    formatter={(value: number) => {
                      return [formatCurrency(value, baseCurrency), "Total Revenue"];
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke="#3B82F6"
                    strokeWidth={3}
                    dot={{ fill: "#3B82F6", strokeWidth: 2, r: 5 }}
                    activeDot={{ r: 7, stroke: "#3B82F6", strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Period Overview */}
          <Card title={`Period Overview (${reportData.payments[0]?.company_base_currency || "USD"} Base Currency)`}>
            <Table columns={overviewColumns} data={calculateTotalsByPeriod()} />
          </Card>

          {/* Individual Payments */}
          <Card title="Individual Payments">
            <Table
              columns={[
                { header: "VM ID", key: "vm_id" },
                {
                  header: "Created",
                  key: "created",
                  render: (item: PaymentRow) => new Date(item.created).toLocaleDateString(),
                },
                {
                  header: "Type",
                  key: "payment_type",
                  render: (item: PaymentRow) =>
                    isRefundPayment(item.payment_type) ? (
                      <span className="text-red-400">refund</span>
                    ) : (
                      <span className="text-gray-300">{item.payment_type}</span>
                    ),
                },
                { header: "Currency", key: "currency" },
                {
                  header: "Amount",
                  key: "amount",
                  // Rows carry unsigned magnitudes, so a refund has to be rendered
                  // as the negative it is or the table contradicts its own totals.
                  render: (item: PaymentRow) => (
                    <span className={isRefundPayment(item.payment_type) ? "text-red-400" : "text-green-400"}>
                      {isRefundPayment(item.payment_type) ? "-" : ""}
                      {formatCurrency(item.amount, item.currency)}
                    </span>
                  ),
                },
                {
                  header: "Tax",
                  key: "tax",
                  render: (item: PaymentRow) => (
                    <span className={isRefundPayment(item.payment_type) ? "text-red-400" : "text-yellow-400"}>
                      {isRefundPayment(item.payment_type) ? "-" : ""}
                      {formatCurrency(item.tax, item.currency)}
                    </span>
                  ),
                },
                { header: "Payment Method", key: "payment_method" },
                {
                  header: "Rate",
                  key: "rate",
                  render: (item: PaymentRow) => {
                    if (item.rate === 1) return "";
                    // Rate is already in human-readable form (e.g., 58000 EUR/BTC)
                    // Display as currency using the base currency
                    return (
                      <span className="text-gray-300">
                        {new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: item.company_base_currency || "USD",
                          maximumFractionDigits: 2,
                        }).format(item.rate)}
                      </span>
                    );
                  },
                },
                { header: "Region", key: "region_name" },
                { header: "Host", key: "host_name" },
              ]}
              data={filteredPayments.map((item, index) => ({
                ...item,
                id: index,
              }))}
            />
          </Card>
        </>
      )}
    </div>
  );
}
