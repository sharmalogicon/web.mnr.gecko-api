"use client";

import { useState } from "react";
import {
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
} from "lucide-react";
import { hasNextPage, PAGE_SIZES, rangeLabel } from "@/lib/api/paging";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";

export interface Column<T> {
  key: string;
  label: string;
  sortable?: boolean;
  width?: string;
  align?: "left" | "center" | "right";
  render?: (value: unknown, row: T) => React.ReactNode;
}

export interface RowAction<T> {
  label: string;
  icon?: React.ReactNode;
  onClick: (row: T) => void;
  variant?: "default" | "destructive";
  separator?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  rowKey: keyof T;
  actions?: RowAction<T>[];
  selectable?: boolean;
  onSelectionChange?: (selected: T[]) => void;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
  };
  /** Server paging (PagedResult). Click-to-sort is off here: GAP G-M00-25. */
  serverPaging?: ServerPaging;
  emptyMessage?: string;
  loading?: boolean;
  onRowClick?: (row: T) => void;
}

export interface ServerPaging {
  page: number;
  pageSize: number;
  totalCount: number;
  hasMore?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function ServerPager({ paging, shown }: { paging: ServerPaging; shown: number }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="gecko-field-helper">
        {rangeLabel(paging.page, paging.pageSize, shown, paging.totalCount)}
      </p>
      <div className="flex items-center gap-2">
        <select
          className="gecko-select gecko-input-sm"
          aria-label="Rows per page"
          value={paging.pageSize}
          onChange={(e) => paging.onPageSizeChange(Number(e.target.value))}
        >
          {[...new Set([...PAGE_SIZES, paging.pageSize])].sort((a, b) => a - b).map((n) => (
            <option key={n} value={n}>
              {n} / page
            </option>
          ))}
        </select>
        <button
          type="button"
          className="gecko-btn gecko-btn-outline gecko-btn-sm"
          disabled={paging.page <= 1}
          onClick={() => paging.onPageChange(paging.page - 1)}
        >
          Prev
        </button>
        <button
          type="button"
          className="gecko-btn gecko-btn-outline gecko-btn-sm"
          disabled={!hasNextPage(paging)}
          onClick={() => paging.onPageChange(paging.page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

// Helper to access property by key
function getProperty<T>(obj: T, key: string): unknown {
  return (obj as Record<string, unknown>)[key];
}

export function DataTable<T>({
  data,
  columns: allColumns,
  rowKey,
  actions,
  selectable,
  onSelectionChange,
  pagination,
  serverPaging,
  emptyMessage = "No data found",
  loading,
  onRowClick,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<Set<unknown>>(new Set());

  // GAP G-M00-25: no sort parameter on the API, and sorting one page would mislead.
  const columns = serverPaging ? allColumns.map((c) => ({ ...c, sortable: false })) : allColumns;

  // A page turn drops the selection: rows of another page are not on screen.
  const clearSelection = () => {
    if (selected.size === 0) return;
    setSelected(new Set());
    onSelectionChange?.([]);
  };
  const pager = serverPaging && (
    <ServerPager
      shown={data.length}
      paging={{
        ...serverPaging,
        onPageChange: (page) => {
          clearSelection();
          serverPaging.onPageChange(page);
        },
        onPageSizeChange: (pageSize) => {
          clearSelection();
          serverPaging.onPageSizeChange(pageSize);
          // Row numbers move with the size: start over.
          serverPaging.onPageChange(1);
        },
      }}
    />
  );

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const toggleSelectAll = () => {
    if (selected.size === data.length) {
      setSelected(new Set());
      onSelectionChange?.([]);
    } else {
      const allKeys = new Set(data.map((row) => getProperty(row, rowKey as string)));
      setSelected(allKeys);
      onSelectionChange?.(data);
    }
  };

  const toggleSelect = (row: T) => {
    const key = getProperty(row, rowKey as string);
    const newSelected = new Set(selected);
    if (newSelected.has(key)) {
      newSelected.delete(key);
    } else {
      newSelected.add(key);
    }
    setSelected(newSelected);
    onSelectionChange?.(data.filter((r) => newSelected.has(getProperty(r, rowKey as string))));
  };

  const sortedData = sortKey && !serverPaging
    ? [...data].sort((a, b) => {
        const aVal = getProperty(a, sortKey);
        const bVal = getProperty(b, sortKey);
        if (aVal === bVal) return 0;
        const cmp = aVal! < bVal! ? -1 : 1;
        return sortDir === "asc" ? cmp : -cmp;
      })
    : data;

  if (loading) {
    return (
      <div className="overflow-hidden rounded-lg border">
        <table className="min-w-full divide-y divide-border">
          <thead className="bg-muted/50">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className="px-4 py-3">
                  <div className="h-4 w-20 animate-pulse rounded bg-muted" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {[...Array(5)].map((_, i) => (
              <tr key={i}>
                {columns.map((col) => (
                  <td key={col.key} className="px-4 py-3">
                    <div className="h-4 w-24 animate-pulse rounded bg-muted" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (data.length === 0) {
    const empty = (
      <div className="flex flex-col items-center justify-center rounded-lg border bg-card py-12 text-center">
        <p className="text-muted-foreground">{emptyMessage}</p>
      </div>
    );
    // Past the last page the way back must stay.
    return pager ? <div className="space-y-4">{empty}{pager}</div> : empty;
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border">
            <thead className="bg-muted/50">
              <tr>
                {selectable && (
                  <th className="w-12 px-4 py-3">
                    <Checkbox
                      checked={selected.size === data.length && data.length > 0}
                      onCheckedChange={toggleSelectAll}
                    />
                  </th>
                )}
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={cn(
                      "px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground",
                      col.align === "right" && "text-right",
                      col.align === "center" && "text-center",
                      col.sortable && "cursor-pointer hover:text-foreground"
                    )}
                    style={{ width: col.width }} // design-check: allow no-inline-style-prop
                    onClick={() => col.sortable && handleSort(col.key)}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-1",
                        col.align === "right" && "justify-end",
                        col.align === "center" && "justify-center"
                      )}
                    >
                      {col.label}
                      {col.sortable && (
                        <span className="ml-1">
                          {sortKey === col.key ? (
                            sortDir === "asc" ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )
                          ) : (
                            <ChevronsUpDown className="h-4 w-4 opacity-50" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
                {actions && actions.length > 0 && (
                  <th className="w-12 px-4 py-3"></th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {sortedData.map((row) => (
                <tr
                  key={String(getProperty(row, rowKey as string))}
                  className={cn(
                    "transition-colors hover:bg-muted/50",
                    selected.has(getProperty(row, rowKey as string)) && "bg-primary/5",
                    onRowClick && "cursor-pointer"
                  )}
                  onClick={() => onRowClick?.(row)}
                >
                  {selectable && (
                    <td
                      className="w-12 px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={selected.has(getProperty(row, rowKey as string))}
                        onCheckedChange={() => toggleSelect(row)}
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "whitespace-nowrap px-4 py-3 text-sm",
                        col.align === "right" && "text-right",
                        col.align === "center" && "text-center"
                      )}
                    >
                      {col.render
                        ? col.render(getProperty(row, col.key), row)
                        : String(getProperty(row, col.key) ?? "")}
                    </td>
                  ))}
                  {actions && actions.length > 0 && (
                    <td
                      className="w-12 px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {actions.map((action, idx) => (
                            <div key={idx}>
                              {action.separator && <DropdownMenuSeparator />}
                              <DropdownMenuItem
                                onClick={() => action.onClick(row)}
                                className={
                                  action.variant === "destructive"
                                    ? "text-destructive"
                                    : ""
                                }
                              >
                                {action.icon && (
                                  <span className="mr-2">{action.icon}</span>
                                )}
                                {action.label}
                              </DropdownMenuItem>
                            </div>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {pager}
      {pagination && !serverPaging && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Showing{" "}
            <span className="font-medium">
              {(pagination.page - 1) * pagination.pageSize + 1}
            </span>{" "}
            to{" "}
            <span className="font-medium">
              {Math.min(pagination.page * pagination.pageSize, pagination.total)}
            </span>{" "}
            of <span className="font-medium">{pagination.total}</span> results
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page === 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={
                pagination.page * pagination.pageSize >= pagination.total
              }
              onClick={() => pagination.onPageChange(pagination.page + 1)}
            >
              Next
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
