import type { MockUser } from "./fixtures";

/** LATER: role-based access. The mock checks no permission yet. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function mockAllows(user: MockUser, route: string): boolean {
  return true;
}
