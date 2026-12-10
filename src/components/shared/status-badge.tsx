"use client";

import { cn } from "@/lib/utils";

type StatusType =
  | "pending"
  | "in_progress"
  | "completed"
  | "passed"
  | "failed"
  | "conditional"
  | "queued"
  | "cancelled"
  | "assigned"
  | "certified"
  | "approved"
  | "rejected"
  | "draft"
  | "shipped"
  | "received"
  | "available"
  | "occupied"
  | "maintenance"
  | "offline"
  | "paid"
  | "overdue"
  | "active"
  | "responding"
  | "resolved"
  | "closed"
  | "cleaning"
  | "repair"
  | "in_service"
  | "storage";

// Maps domain status → gecko-badge variant + dot color class. Keeps the
// status palette consistent with the rest of the gecko design system.
const STATUS_MAP: Record<StatusType, { gecko: string; dotClass: string; label: string }> = {
  pending:     { gecko: "gecko-badge-warning", dotClass: "gecko-status-dot-warning", label: "Pending" },
  in_progress: { gecko: "gecko-badge-info",    dotClass: "gecko-status-dot-info",    label: "In Progress" },
  completed:   { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Completed" },
  passed:      { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Passed" },
  failed:      { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Failed" },
  conditional: { gecko: "gecko-badge-accent",  dotClass: "gecko-status-dot-accent",  label: "Conditional" },
  queued:      { gecko: "gecko-badge-gray",    dotClass: "gecko-status-dot-neutral", label: "Queued" },
  cancelled:   { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Cancelled" },
  assigned:    { gecko: "gecko-badge-primary", dotClass: "gecko-status-dot-primary", label: "Assigned" },
  certified:   { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Certified" },
  approved:    { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Approved" },
  rejected:    { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Rejected" },
  draft:       { gecko: "gecko-badge-gray",    dotClass: "gecko-status-dot-neutral", label: "Draft" },
  shipped:     { gecko: "gecko-badge-info",    dotClass: "gecko-status-dot-info",    label: "Shipped" },
  received:    { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Received" },
  available:   { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Available" },
  occupied:    { gecko: "gecko-badge-info",    dotClass: "gecko-status-dot-info",    label: "Occupied" },
  maintenance: { gecko: "gecko-badge-warning", dotClass: "gecko-status-dot-warning", label: "Maintenance" },
  offline:     { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Offline" },
  paid:        { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Paid" },
  overdue:     { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Overdue" },
  active:      { gecko: "gecko-badge-error",   dotClass: "gecko-status-dot-danger",  label: "Active" },
  responding:  { gecko: "gecko-badge-info",    dotClass: "gecko-status-dot-info",    label: "Responding" },
  resolved:    { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "Resolved" },
  closed:      { gecko: "gecko-badge-gray",    dotClass: "gecko-status-dot-neutral", label: "Closed" },
  cleaning:    { gecko: "gecko-badge-info",    dotClass: "gecko-status-dot-info",    label: "Cleaning" },
  repair:      { gecko: "gecko-badge-accent",  dotClass: "gecko-status-dot-accent",  label: "Repair" },
  in_service:  { gecko: "gecko-badge-success", dotClass: "gecko-status-dot-success", label: "In Service" },
  storage:     { gecko: "gecko-badge-accent",  dotClass: "gecko-status-dot-accent",  label: "Storage" },
};

type BadgeMeta = { gecko: string; dotClass: string; label: string };
type Tone = "warning" | "info" | "success" | "accent" | "gray" | "error" | "primary";

const DOT: Record<Tone, string> = {
  warning: "warning",
  info: "info",
  success: "success",
  accent: "accent",
  gray: "neutral",
  error: "danger",
  primary: "primary",
};
const tone = (t: Tone, label: string): BadgeMeta => ({
  gecko: `gecko-badge-${t}`,
  dotClass: `gecko-status-dot-${DOT[t]}`,
  label,
});

// API values per record type. A value that is not here shows as a grey badge with the raw text.
const RECORD_STATUS = {
  case: {
    OPEN: tone("gray", "Open"),
    ESTIMATING: tone("info", "Estimating"),
    AWAITING_APPROVAL: tone("warning", "Awaiting approval"),
    APPROVED: tone("primary", "Approved"),
    IN_REPAIR: tone("accent", "In repair"),
    COMPLETED: tone("success", "Completed"),
    CLOSED: tone("gray", "Closed"),
    DECLINED: tone("error", "Declined"),
    AS_IS: tone("gray", "As is"),
    SCRAP: tone("error", "Scrap"),
    CANCELLED: tone("error", "Cancelled"),
  },
  survey: {
    DRAFT: tone("gray", "Draft"),
    COMPLETED: tone("success", "Completed"),
    SUPERSEDED: tone("gray", "Superseded"),
    CANCELLED: tone("error", "Cancelled"),
  },
  // ck_estimate__status, docs/database/10_gecko_repair/12_est.sql
  estimate: {
    DRAFT: tone("gray", "Draft"),
    PENDING_INTERNAL: tone("warning", "Pending internal"),
    READY_TO_SEND: tone("info", "Ready to send"),
    SENT: tone("info", "Sent"),
    PARTIALLY_APPROVED: tone("primary", "Partially approved"),
    APPROVED: tone("success", "Approved"),
    REJECTED: tone("error", "Rejected"),
    EXPIRED: tone("error", "Expired"),
    CANCELLED: tone("error", "Cancelled"),
    SUPERSEDED: tone("gray", "Superseded"),
  },
  workOrder: {
    PLANNED: tone("gray", "Planned"),
    RELEASED: tone("primary", "Released"),
    IN_PROGRESS: tone("info", "In progress"),
    ON_HOLD: tone("warning", "On hold"),
    AWAITING_QC: tone("accent", "Awaiting QC"),
    COMPLETED: tone("success", "Completed"),
    CANCELLED: tone("error", "Cancelled"),
  },
  visit: {
    IN_DEPOT: tone("info", "In depot"),
    OUT: tone("gray", "Out"),
    CANCELLED: tone("error", "Cancelled"),
  },
} satisfies Record<string, Record<string, BadgeMeta>>;

export type StatusRecordType = keyof typeof RECORD_STATUS;

// Two maps: a work order has its own scale (decision 6).
const PRIORITY = {
  case: { NORMAL: "Normal", URGENT: "Urgent", EXPRESS: "Express" },
  workOrder: { LOW: "Low", NORMAL: "Normal", HIGH: "High", URGENT: "Urgent" },
} satisfies Record<string, Record<string, string>>;
const PRIORITY_TONE: Record<keyof typeof PRIORITY, Record<string, string>> = {
  case: { NORMAL: "gecko-badge-gray", URGENT: "gecko-badge-warning", EXPRESS: "gecko-badge-error" },
  workOrder: { LOW: "gecko-badge-gray", NORMAL: "gecko-badge-info", HIGH: "gecko-badge-warning", URGENT: "gecko-badge-error" },
};

/** `scale="case"`: cases, cleaning and PTI jobs. `scale="workOrder"`: work orders. */
export function PriorityBadge({ scale, priority }: { scale: keyof typeof PRIORITY; priority: string }) {
  const labels: Record<string, string> = PRIORITY[scale];
  return (
    <span className={cn("gecko-badge", PRIORITY_TONE[scale][priority] ?? "gecko-badge-gray")}>
      {labels[priority] ?? priority}
    </span>
  );
}

type StatusBadgeProps = { label?: string; showDot?: boolean } & (
  | { recordType: StatusRecordType; status: string }
  // Lower-case use: LEGACY until its page's batch.
  | { recordType?: undefined; status: StatusType }
);

export function StatusBadge({ recordType, status, label, showDot = true }: StatusBadgeProps) {
  const map: Record<string, BadgeMeta | undefined> = recordType ? RECORD_STATUS[recordType] : STATUS_MAP;
  const meta = map[status];
  const displayLabel = label || meta?.label || status;

  if (!meta) {
    return <span className="gecko-badge gecko-badge-gray">{displayLabel}</span>;
  }

  return (
    <span className={cn("gecko-badge", meta.gecko)}>
      {showDot && (
        <span className={`gecko-status-dot ${meta.dotClass}`} aria-hidden="true" />
      )}
      {displayLabel}
    </span>
  );
}

// Stock badge — quantity vs. minimum threshold.
type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

const STOCK_MAP: Record<StockStatus, { gecko: string; label: string }> = {
  in_stock:     { gecko: "gecko-badge-success", label: "In Stock" },
  low_stock:    { gecko: "gecko-badge-warning", label: "Low Stock" },
  out_of_stock: { gecko: "gecko-badge-error",   label: "Out of Stock" },
};

interface StockBadgeProps {
  quantity: number;
  minimum: number;
}

export function StockBadge({ quantity, minimum }: StockBadgeProps) {
  const status: StockStatus =
    quantity === 0
      ? "out_of_stock"
      : quantity <= minimum
        ? "low_stock"
        : "in_stock";
  const meta = STOCK_MAP[status];

  return <span className={cn("gecko-badge", meta.gecko)}>{quantity}</span>;
}
