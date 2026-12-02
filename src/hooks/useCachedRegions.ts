import { useCallback } from "react";
import type { AdminRegionInfo } from "../lib/api";
import { useAdminApi } from "./useAdminApi";
import { useCached } from "./useCached";

export function useCachedRegions(expires: number = 300) {
  const adminApi = useAdminApi();

  const loader = useCallback(async () => {
    const response = await adminApi.getRegions({ limit: 100 });
    return response.data;
  }, [adminApi]);

  return useCached<AdminRegionInfo[]>("regions", loader, expires);
}
