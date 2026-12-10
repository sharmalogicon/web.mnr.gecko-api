"use client";

import { useEffect } from "react";
import { create } from "zustand";

/** The record number a detail page shows in the breadcrumb and tab title. */
export const useShellTitleStore = create<{ title: string | null }>(() => ({ title: null }));

export function useShellTitle(title: string | null | undefined) {
  useEffect(() => {
    useShellTitleStore.setState({ title: title || null });
    return () => useShellTitleStore.setState({ title: null });
  }, [title]);
}

export const isGuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
