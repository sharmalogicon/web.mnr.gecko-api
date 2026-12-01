import type { P } from "@/lib/api/types";

export type Branch = P<"BranchResponse">;

/** The depots the picker offers: every active branch. LATER: role-based access limits it here. */
export function depotOptions(all: Branch[]): Branch[] {
  return all.filter((b) => b.isActive).sort((a, b) => a.branchCode.localeCompare(b.branchCode));
}
