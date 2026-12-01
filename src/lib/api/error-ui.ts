"use client";

import { useCallback } from "react";
import { useToast } from "@/components/ui/Toast";
import { isAbort, problemOf, type ApiError } from "./problem";

/** @contract none — how a failure reads on screen */
export interface DescribedError {
  title: string;
  message: string;
  tone: "danger" | "warning";
  /** Offer Reload (the form keeps what the user typed until they press it). */
  reload: boolean;
}

/** One table for how a failure reads: the server's own words first. */
export function describeError(error: ApiError): DescribedError {
  const message = error.detail ?? "";
  const warning = (title: string): DescribedError => ({ title, message, tone: "warning", reload: false });
  if (error.isOffline) return { title: "Cannot reach the server.", message: "", tone: "danger", reload: false };
  if (error.isConcurrency) return { title: "Changed by someone else", message: error.detail ?? error.title ?? "", tone: "warning", reload: true };
  if (error.isServerError) return { title: error.title ?? "Something went wrong on the server.", message, tone: "danger", reload: false };
  switch (error.status) {
    case 400:
      return warning(error.title ?? "Some of the data was not accepted.");
    case 401:
      return warning(error.title ?? "Your session has ended. Sign in again.");
    case 403:
      return warning("You do not have permission for this.");
    case 404:
      return warning(error.title ?? "Not found");
    case 429:
      return { ...warning(error.retryAfter ? `Too many requests: try again in ${error.retryAfter} s.` : (error.title ?? "Too many requests.")), message: "" };
    default:
      return warning(error.title ?? `Request failed (${error.status}).`);
  }
}

/** Splits a 400: messages for the fields the form shows, and the rest for above the form. */
export function splitFieldErrors(error: ApiError, fields: readonly string[]): { fields: Record<string, string>; form: string[] } {
  const known: Record<string, string> = {};
  const form: string[] = [];
  for (const [path, message] of Object.entries(error.fieldMap)) {
    if (fields.includes(path)) known[path] = message;
    else form.push(message);
  }
  return { fields: known, form };
}

export function useErrorToast() {
  const { toast } = useToast();
  return useCallback(
    (err: unknown) => {
      if (isAbort(err)) return;
      const error = problemOf(err);
      const d = describeError(error);
      const reference = error.reference ? `Reference ${error.reference}` : "";
      toast({ variant: d.tone, title: d.title, message: [d.message, reference].filter(Boolean).join(" · ") || undefined });
    },
    [toast],
  );
}
