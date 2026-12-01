import { apiClient } from "./client";
import type { P, PagedResult } from "./types";

/** Platform calls of the shell: who, where, which company. */
export const fetchMe = () => apiClient.get<P<"MeResponse">>("/auth/me");

/** Every page of /api/branches (active ones only: the server's default). */
export async function fetchBranches(): Promise<P<"BranchResponse">[]> {
  const all: P<"BranchResponse">[] = [];
  for (let page = 1; ; page++) {
    const result = await apiClient.get<PagedResult<P<"BranchResponse">>>("/api/branches", {
      query: { Page: page, PageSize: 200, IncludeTotal: page === 1 },
    });
    all.push(...result.items);
    if (!result.hasMore || result.items.length === 0) return all;
  }
}

export const fetchCompany = (branchId: string, signal?: AbortSignal) =>
  apiClient.get<P<"CompanyResponse">>("/api/master/company", { query: { branchId }, signal });
