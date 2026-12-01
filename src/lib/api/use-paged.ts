"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDepot } from "@/lib/auth/session";
import { wantsTotal, withTotal } from "./paging";
import type { ApiError } from "./problem";
import type { PagedResult } from "./types";

/** @contract none — UI paging input */
export interface PageRequest {
  page: number;
  pageSize: number;
  includeTotal: boolean;
  branchId: string | null;
}

/**
 * Depot-aware paged query: `branchId` is part of the key; the total is counted on page 1 and kept after that.
 * `filters` must hold everything else the list depends on.
 */
export function usePaged<T>(
  name: string,
  filters: Record<string, unknown>,
  page: number,
  pageSize: number,
  list: (request: PageRequest, signal: AbortSignal) => Promise<PagedResult<T>>,
) {
  const client = useQueryClient();
  const { branchId } = useDepot();
  const listKey = [name, branchId, filters, pageSize];
  const totalKey = [...listKey, "total"];
  return useQuery<PagedResult<T>, ApiError>({
    queryKey: [...listKey, page],
    queryFn: async ({ signal }) => {
      const known = client.getQueryData<number>(totalKey);
      const includeTotal = wantsTotal(page, known);
      const result = await list({ page, pageSize, includeTotal, branchId }, signal);
      if (includeTotal) client.setQueryData(totalKey, result.totalCount);
      return withTotal(result, includeTotal, known);
    },
  });
}
