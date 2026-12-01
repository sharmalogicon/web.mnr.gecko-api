import type { P, R } from "../types";

/** Thai-depot style data, invented. Guids, opaque base64 rowVersion, times with +07:00. */

const guid = (kind: number, n: number) => `${kind.toString(16).padStart(8, "0")}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const rowVersion = (n: number) => btoa(String.fromCharCode(0, 0, 0, 0, 0, 1, (n >> 8) & 255, n & 255));

/** Local depot time (+07:00), `days` before 2026-11-30. */
function at(days: number, hour: number): string {
  const day = new Date(Date.UTC(2026, 10, 30 - days)).toISOString().slice(0, 10);
  return `${day}T${String(hour).padStart(2, "0")}:15:00+07:00`;
}

// ─── Users (password Mock#2026, mock only) ───────────────────────────────────

export const MOCK_PASSWORD = "Mock#2026";
const TENANT = guid(1, 1);

export interface MockUser {
  userName: string;
  passwordExpired: boolean;
  me: P<"MeResponse">;
}

function user(n: number, userName: string, firstName: string, role: string, modules: string[], passwordExpired = false): MockUser {
  return {
    userName,
    passwordExpired,
    me: {
      userId: guid(2, n),
      tenantId: TENANT,
      userType: "STAFF",
      branches: [],
      modules,
      roles: [role],
      permissions: [],
      branchPermissions: [],
      firstName,
      lastName: null,
      email: `${userName}@depot.example`,
      userName,
    },
  };
}

export const USERS: MockUser[] = [
  user(1, "owner", "เจ้าของ ทดสอบ", "TENANT_OWNER", ["REPAIR", "REVENUE"]),
  user(2, "manager", "ผู้จัดการ ทดสอบ", "REPAIR_MANAGER", ["REPAIR", "REVENUE"]),
  user(3, "expired", "Expired Password", "REPAIR_ESTIMATOR", ["REPAIR"], true),
  user(4, "nomodule", "No Module", "TOS_OPERATOR", ["TOS"]),
];

// ─── Depots ──────────────────────────────────────────────────────────────────

function branch(n: number, branchCode: string, displayName: string, city: string, isActive = true): P<"BranchResponse"> {
  return {
    branchId: guid(3, n),
    branchCode,
    displayName,
    branchType: "DEPOT",
    unlocode: null,
    addressLine1: null,
    addressLine2: null,
    city,
    countryCode: "TH",
    timezone: "Asia/Bangkok",
    defaultLocale: "th-TH",
    isActive,
    createdAt: "2026-01-05T09:00:00+07:00",
    updatedAt: "2026-01-05T09:00:00+07:00",
  };
}

export const BRANCHES = [
  branch(1, "LCB", "Laem Chabang Depot", "Chon Buri"),
  branch(2, "LKB", "Lat Krabang Depot", "Bangkok"),
  branch(3, "SRC", "Si Racha Depot (closed)", "Chon Buri", false),
];

function company(n: number, branchId: string, nameEn: string, shortName: string | null): [string, P<"CompanyResponse">] {
  return [
    branchId,
    {
      companyId: guid(4, n),
      companyCode: `MOCK${n}`,
      nameEn,
      nameLocal: null,
      shortName,
      taxId: null,
      taxBranchCode: null,
      defaultCurrency: "THB",
      countryCode: "TH",
      isActive: true,
    },
  ];
}

/** Company per branch. */
export const COMPANIES = new Map([
  company(1, BRANCHES[0].branchId, "Mock Eastern Depot Co., Ltd.", "MOCK EAST"),
  company(2, BRANCHES[1].branchId, "Mock Bangkok Depot Co., Ltd.", null),
]);

// ─── Cases (72) and units ────────────────────────────────────────────────────

const STATUSES = ["OPEN", "ESTIMATING", "AWAITING_APPROVAL", "APPROVED", "IN_REPAIR", "COMPLETED", "CLOSED", "DECLINED", "AS_IS", "SCRAP", "CANCELLED"];
const CLOSED = ["CLOSED", "DECLINED", "AS_IS", "SCRAP", "CANCELLED"];
const KINDS = ["DAMAGE", "OFF_HIRE", "ON_HIRE", "CLEANING", "PTI", "MODIFICATION", "PERIODIC"];
const PRIORITIES = ["NORMAL", "NORMAL", "URGENT", "EXPRESS"];
const PREFIXES = ["MOCU", "TSTU", "DEMU"];
const pick = <T>(list: readonly T[], n: number): T => list[n % list.length];

/** Each container comes back once: cases n and n + 36 are the same box. */
const boxOf = (n: number) => (n - 1) % 36;
const containerNo = (box: number) => `${pick(PREFIXES, box)}${410000 + box * 137}${box % 10}`;
const isReefer = (box: number) => box % 5 === 0;

/** Latest first. The status cycle (11) and box cycle (36) are coprime: every mix occurs. */
export const CASES: R<"CaseDto">[] = Array.from({ length: 72 }, (_, i) => {
  const n = 72 - i;
  const box = boxOf(n);
  // The first visit of a box is over.
  const status = n <= 36 ? pick(CLOSED, n) : pick(STATUSES, n);
  const closed = CLOSED.includes(status);
  const days = (72 - n) * 2;
  return {
    repairCaseId: guid(5, n),
    branchId: BRANCHES[box % 2].branchId,
    caseNo: `CASE-2026-${String(n).padStart(5, "0")}`,
    containerId: guid(6, box + 1),
    containerNo: containerNo(box),
    isoCode: isReefer(box) ? "45R1" : "42G1",
    equipmentCategory: isReefer(box) ? "REEFER" : "DRY",
    sizeFt: "40",
    unitProfileId: guid(7, box + 1),
    equipmentVisitId: guid(8, n),
    ownerPartyCode: pick(["LINER-A", "LINER-B", "LESSOR-A"], box),
    userPartyCode: null,
    caseKind: pick(KINDS, n),
    status,
    priority: pick(PRIORITIES, n),
    openedBySource: "USER",
    sourceSurveyRef: null,
    slaEstimateDueAt: at(days - 1, 17),
    slaRepairDueAt: at(days - 5, 17),
    openedAt: at(days, 8),
    completedAt: status === "COMPLETED" || status === "CLOSED" ? at(days, 15) : null,
    closedAt: closed ? at(days, 16) : null,
    closeReason: closed ? "Mock" : null,
    remarks: null,
    isOverdue: (["OPEN", "ESTIMATING"].includes(status) && days > 2) || (["APPROVED", "IN_REPAIR"].includes(status) && days > 5),
    rowVersion: rowVersion(n),
  };
});

const UNIT_STATUS: Record<string, string> = {
  OPEN: "AWAITING_SURVEY",
  ESTIMATING: "AWAITING_ESTIMATE",
  AWAITING_APPROVAL: "AWAITING_APPROVAL",
  APPROVED: "AWAITING_REPAIR",
  IN_REPAIR: "IN_REPAIR",
};

/** One unit per box, except the last four: cases without a unit profile lookup answer 404. */
export const UNITS: R<"UnitProfileDto">[] = Array.from({ length: 32 }, (_, box) => {
  const open = CASES.find((c) => c.containerNo === containerNo(box) && c.status in UNIT_STATUS);
  return {
    unitProfileId: guid(7, box + 1),
    containerId: guid(6, box + 1),
    containerNo: containerNo(box),
    isoCode: isReefer(box) ? "45R1" : "42G1",
    equipmentCategory: isReefer(box) ? "REEFER" : "DRY",
    sizeFt: "40",
    internalLengthM: null,
    internalWidthM: null,
    internalHeightM: null,
    doorOpeningWidthM: null,
    doorOpeningHeightM: null,
    cubeM3: null,
    floorType: null,
    tankShellMaterial: null,
    tankTestPressureBar: null,
    tankCapacityL: null,
    tankImoType: null,
    reeferRefrigerant: isReefer(box) ? "R134a" : null,
    reeferSetpointMinC: isReefer(box) ? -30 : null,
    reeferSetpointMaxC: isReefer(box) ? 30 : null,
    atpValidUntil: null,
    lastPtiAt: null,
    lastPtiResult: null,
    repairStatus: open ? UNIT_STATUS[open.status] : "NONE",
    openRepairCaseId: open?.repairCaseId ?? null,
    rowVersion: rowVersion(1000 + box),
  };
});
for (const c of CASES) if (!UNITS.some((u) => u.unitProfileId === c.unitProfileId)) c.unitProfileId = null;
