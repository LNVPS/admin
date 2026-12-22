import { useEffect, useState } from "react";
import { trendMethods } from "../utils/paymentMethodTrend";
import { useAdminApi } from "./useAdminApi";

export function usePaymentMethodOptions(companyId: number | null, startDate: string, endDate: string): string[] {
  const api = useAdminApi();
  const [methods, setMethods] = useState<string[]>([]);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    api
      .getPaymentMethodTrendReport({
        start_date: startDate,
        end_date: endDate,
        company_id: companyId,
        interval: "yearly",
      })
      .then((data) => {
        if (!cancelled) setMethods(trendMethods(data.periods));
      })
      .catch(() => {
        if (!cancelled) setMethods([]);
      });
    return () => {
      cancelled = true;
    };
  }, [api, companyId, startDate, endDate]);

  return methods;
}
