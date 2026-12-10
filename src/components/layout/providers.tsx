"use client";

import { useEffect, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { QueryClientProvider } from "@tanstack/react-query";
import { DetailSpinner } from "@/components/ui/LoadingState";
import { EmptyState } from "@/components/ui/EmptyState";
import { ToastProvider } from "@/components/ui/Toast";
import { queryClient } from "@/lib/api/query-client";
import { isPublic } from "@/lib/auth/nav";
import { SessionProvider, useSession } from "@/lib/auth/session";
import { PREF_THEME, usePref } from "@/lib/preferences";
import styles from "./app-shell.module.css";

const MockToolbar =
  process.env.NEXT_PUBLIC_REPAIR_API_MOCK === "1"
    ? dynamic(() => import("@/lib/api/mock/MockToolbar").then((m) => m.MockToolbar), { ssr: false })
    : null;

/** Keeps <html> in step with the remembered theme (both dark selectors are wired). */
function useTheme() {
  const [theme] = usePref(PREF_THEME, "light");
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
}

/** Pages (and their queries) mount only for a signed-in user with the REPAIR module. */
function SessionGate({ children }: { children: ReactNode }) {
  const { status, signedOut, retry, signOut } = useSession();
  const router = useRouter();
  const path = usePathname() ?? "/";
  const open = isPublic(path);
  useTheme();

  useEffect(() => {
    if (status !== "anonymous" || open) return;
    const here = window.location.pathname + window.location.search;
    router.replace(signedOut ? "/login" : `/login?next=${encodeURIComponent(here)}`);
  }, [status, open, signedOut, router]);

  if (path === "/forgot-password") return <>{children}</>;
  if (status === "offline")
    return (
      <div className={styles.fullPage}>
        <EmptyState variant="error" title="Cannot reach the server" primary={{ label: "Retry", onClick: retry }} />
      </div>
    );
  if (status === "noModule")
    return (
      <div className={styles.fullPage}>
        <EmptyState icon="lock" title="M&R is not part of your subscription" primary={{ label: "Sign out", onClick: () => void signOut() }} />
      </div>
    );
  if (status === "authenticated" || (status === "anonymous" && open)) return <>{children}</>;
  return (
    <div className={styles.fullPage}>
      <DetailSpinner />
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <SessionProvider>
          <SessionGate>{children}</SessionGate>
          {MockToolbar && <MockToolbar />}
        </SessionProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
