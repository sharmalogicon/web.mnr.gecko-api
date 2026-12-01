/** Mock behaviour the dev toolbar drives: latency, "fail the next call", the signed-in user. Mock mode only. */

export const FAIL_KINDS = ["401", "403", "409", "500", "offline"] as const;
export type FailKind = (typeof FAIL_KINDS)[number];
export const LATENCIES = ["fast", "normal", "slow"] as const;
export type Latency = (typeof LATENCIES)[number];

let latency: Latency = "normal";
let failNext: FailKind | null = null;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const getLatency = () => latency;
export function setLatency(value: Latency) {
  latency = value;
  emit();
}

export const getFailNext = () => failNext;
export function setFailNext(value: FailKind | null) {
  failNext = value;
  emit();
}
export function takeFailure(): FailKind | null {
  const kind = failNext;
  if (kind) setFailNext(null);
  return kind;
}

export const delayMs = () => (latency === "fast" ? 0 : latency === "slow" ? 2000 : 150);

// ─── The emulated refresh cookie: a mock user name, never a token ────────────

const SESSION_FLAG = "gecko.mnr.mock.user";
let current: string | null | undefined;

export function sessionUser(): string | null {
  if (current === undefined) {
    try {
      current = sessionStorage.getItem(SESSION_FLAG);
    } catch {
      current = null;
    }
  }
  return current;
}

export function setSessionUser(userName: string | null) {
  current = userName;
  try {
    if (userName) sessionStorage.setItem(SESSION_FLAG, userName);
    else sessionStorage.removeItem(SESSION_FLAG);
  } catch {
    // No storage (tests, private window): the module state is enough.
  }
}
