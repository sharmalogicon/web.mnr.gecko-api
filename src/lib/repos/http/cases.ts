import { apiClient, listPaged } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema/repair";
import type { NumbersOf, PagedResult, R } from "@/lib/api/types";

/** The async repo every batch follows: types from the contract, one function per route, failures as ApiError. */

export type CaseDto = R<"CaseDto">;
export type UnitProfileDto = R<"UnitProfileDto">;
export type CaseQuery = NumbersOf<NonNullable<paths["/api/repair/cases"]["get"]["parameters"]["query"]>>;

export const casesRepo = {
  list: (query: CaseQuery, signal?: AbortSignal): Promise<PagedResult<CaseDto>> => listPaged<CaseDto>("/cases", query, signal),
};

export const unitsRepo = {
  byContainer: (containerNo: string, signal?: AbortSignal) =>
    apiClient.get<UnitProfileDto>(`/api/repair/units/by-container/${encodeURIComponent(containerNo)}`, { signal }),
};
