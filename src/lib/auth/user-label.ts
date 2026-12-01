import type { P } from "@/lib/api/types";

type Me = P<"MeResponse">;

/** `firstName` may hold the whole name: never split a Thai name on a space. */
export function displayName(user: Me | null): string {
  if (!user) return "";
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.userName || user.email || "";
}

const segmenter = new Intl.Segmenter("th", { granularity: "grapheme" });
const firstLetter = (s: string) => [...segmenter.segment(s)][0]?.segment ?? "";

export function initials(user: Me | null): string {
  const names = [user?.firstName, user?.lastName].map((s) => s?.trim()).filter((s): s is string => !!s);
  if (!names.length) names.push(displayName(user));
  return names.map(firstLetter).join("").toUpperCase();
}

/** "REPAIR_MANAGER@<branch>" → "M&R Manager". */
export function roleLabel(role: string | undefined): string {
  return (role ?? "")
    .split("@")[0]
    .split("_")
    .filter(Boolean)
    .map((w) => (w === "REPAIR" ? "M&R" : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(" ");
}
