import type { components as RepairComponents } from "./schema/repair";
import type { components as PlatformComponents } from "./schema/platform";

/**
 * Shapes come from the OpenAPI export (`npm run api:types` regenerates ./schema/*). Page code uses
 * `R<'CaseDto'>` / `P<'MeResponse'>`; nobody hand-writes a DTO the contract already has.
 */

/**
 * The export types integers and numbers as `number | string`; the server sends JSON numbers. Only members
 * that allow BOTH are narrowed to number, so real strings stay strings (and `unknown` stays unknown).
 */
export type NumbersOf<T> = unknown extends T
  ? T
  : [string] extends [T]
    ? [number] extends [T]
      ? Exclude<T, string>
      : T
    : T extends (infer U)[]
      ? NumbersOf<U>[]
      : T extends object
        ? { [K in keyof T]: NumbersOf<T[K]> }
        : T;

export type R<K extends keyof RepairComponents["schemas"]> = NumbersOf<RepairComponents["schemas"][K]>;
export type P<K extends keyof PlatformComponents["schemas"]> = NumbersOf<PlatformComponents["schemas"][K]>;

/**
 * With `includeTotal=false` `totalCount` is only a lower bound: use `hasMore`.
 * @contract repair PagedResultOfCaseDto
 */
export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages?: number;
  hasMore?: boolean;
  nextCursor?: string | null;
}
