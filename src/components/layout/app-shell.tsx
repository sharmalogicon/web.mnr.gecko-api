"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { fetchCompany } from "@/lib/api/foundation";
import { allowed, NAV, routeAllowed, rowFor } from "@/lib/auth/nav";
import { LANDING } from "@/lib/auth/next-path";
import { useDepot, useSession } from "@/lib/auth/session";
import { displayName, initials, roleLabel } from "@/lib/auth/user-label";
import { PREF_COLLAPSED, PREF_LANGUAGE, PREF_THEME, usePref } from "@/lib/preferences";
import { isGuid, useShellTitleStore } from "@/lib/shell-title";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { ContainerSearch } from "./container-search";
import { DepotPicker } from "./depot-picker";
import styles from "./app-shell.module.css";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function titleCaseSegment(s: string) {
  return s.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function useNavMatch(pathname: string | null) {
  const recordTitle = useShellTitleStore((state) => state.title);
  return useMemo(() => {
    const path = pathname ?? "/";
    const segments = path.split("/").filter(Boolean);

    if (segments.length === 0) {
      return { pageTitle: "Workspace", breadcrumbs: ["Workspace"] };
    }

    const mod = NAV.find((m) => m.id === segments[0]);
    if (!mod) {
      const label = titleCaseSegment(segments[0]);
      return { pageTitle: label, breadcrumbs: [label] };
    }

    const matches = (mod.children ?? []).filter(
      (c) => path === c.path || path.startsWith(c.path + "/")
    );
    const child = matches.length
      ? matches.reduce((longest, c) =>
          c.path.length > longest.path.length ? c : longest
        )
      : null;

    if (!child) {
      return { pageTitle: mod.label, breadcrumbs: [mod.label] };
    }

    if (path === child.path) {
      return {
        pageTitle: child.label,
        breadcrumbs: [mod.label, child.label],
      };
    }

    const remainder = path.slice(child.path.length).replace(/^\/+/, "");
    const last = decodeURIComponent(
      remainder.split("/").filter(Boolean).pop() || ""
    );
    // The page's own record number wins; a guid is never shown.
    const detail = recordTitle ?? (isGuid(last) ? "" : last);
    return {
      pageTitle: detail || child.label,
      breadcrumbs: [mod.label, child.label, detail].filter(Boolean),
    };
  }, [pathname, recordTitle]);
}

/** The company of the chosen depot; "M&R" for all depots, or when the branch has none. */
function useWordmark() {
  const { branchId } = useDepot();
  const { data } = useQuery({
    queryKey: ["company", branchId],
    queryFn: ({ signal }) => fetchCompany(branchId ?? "", signal),
    enabled: branchId !== null,
    staleTime: Infinity,
  });
  return (branchId && data && (data.shortName ?? data.nameEn)) || "M&R";
}

// Every row of the tree the user may open.
const visibleNav = () =>
  NAV.map((m) => ({ ...m, children: m.children.filter((c) => allowed(c.access)) })).filter((m) => m.children.length > 0);

const settingsPath = () => (routeAllowed("/settings") ? "/settings" : "/settings/profile");

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function Sidebar({
  collapsed,
}: {
  collapsed: boolean;
}) {
  const pathname = usePathname();
  const { user, signOut } = useSession();
  const wordmark = useWordmark();
  const activeModule = pathname ? pathname.split("/")[1] : "dashboard";
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set([activeModule]));

  useEffect(() => {
    if (activeModule) {
      setOpenGroups((prev) => new Set([...prev, activeModule]));
    }
  }, [activeModule]);

  const toggleGroup = (id: string) => {
    const next = new Set(openGroups);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpenGroups(next);
  };

  return (
    <aside
      className={`gecko-sidebar ${collapsed ? "gecko-sidebar-collapsed" : ""}`}
      style={{ position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 40 }}
    >
      <div className="gecko-sidebar-brand">
        <div className="gecko-logo" style={{ background: "var(--gecko-primary-600)" }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12h4l3-9 4 18 3-9h4" />
          </svg>
        </div>
        {!collapsed && (
          <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.1 }}>
            <span className="gecko-logo-text" style={{ fontSize: 15 }}>GECKO</span>
            <span className={styles.wordmark} title={wordmark}>{wordmark}</span>
          </div>
        )}
      </div>

      <nav className="gecko-sidebar-nav" role="navigation" aria-label="Main navigation" style={{ overflowY: "auto" }}>
        {visibleNav().map((mod) => {
          const isActiveMod = activeModule === mod.id;
          const isOpen = openGroups.has(mod.id);
          return (
            <div key={mod.id}>
              <button
                className={`gecko-nav-item${isActiveMod ? " gecko-nav-item-active" : ""}`}
                aria-expanded={mod.children ? isOpen : undefined}
                aria-controls={mod.children ? `nav-group-${mod.id}` : undefined}
                onClick={() => { if (!collapsed) toggleGroup(mod.id); }}
                title={collapsed ? mod.label : ""}
              >
                <Icon name={mod.icon} size={18} />
                {!collapsed && (
                  <>
                    <span style={{ flex: 1, textAlign: "left" }}>{mod.label}</span>
                    {mod.children && (
                      <Icon name="chevronDown" size={14} className="gecko-nav-chevron" />
                    )}
                  </>
                )}
              </button>
              {!collapsed && isOpen && mod.children && (() => {
                const matches = mod.children.filter(
                  (c) => pathname === c.path || pathname?.startsWith(c.path + "/")
                );
                const activeChildId = matches.length > 0
                  ? matches.reduce((longest, c) =>
                      c.path.length > longest.path.length ? c : longest
                    ).id
                  : null;
                return (
                  <div id={`nav-group-${mod.id}`} className="gecko-nav-children">
                    {mod.children.map((child) => {
                      const active = child.id === activeChildId;
                      return (
                        <Link
                          key={child.id}
                          href={child.path}
                          className={`gecko-nav-child${active ? " gecko-nav-child-active" : ""}`}
                          aria-current={active ? "page" : undefined}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </nav>

      <div className="gecko-sidebar-footer">
        {!collapsed ? (
          <>
            <Link
              href={settingsPath()}
              className="gecko-nav-item"
              style={{ marginBottom: 4 }}
            >
              <Icon name="settings" size={18} />
              <span style={{ flex: 1, textAlign: "left" }}>Settings</span>
            </Link>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 4px" }}>
              <div className="gecko-avatar gecko-avatar-accent">{initials(user)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--gecko-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {displayName(user)}
                </div>
                <div style={{ fontSize: 11, color: "var(--gecko-text-secondary)" }}>
                  {roleLabel(user?.roles[0])}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="gecko-btn gecko-btn-ghost gecko-btn-icon gecko-btn-sm gecko-text-secondary"
                title="Sign out"
                aria-label="Sign out"
              >
                <Icon name="logOut" size={15} />
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
            <Link
              href={settingsPath()}
              className="gecko-btn gecko-btn-ghost gecko-btn-icon gecko-btn-sm"
              title="Settings"
            >
              <Icon name="settings" size={18} />
            </Link>
            <div className="gecko-avatar gecko-avatar-accent">{initials(user)}</div>
          </div>
        )}
      </div>
    </aside>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

function Header({
  collapsed,
  onToggleSidebar,
  pageTitle,
  breadcrumbs,
}: {
  collapsed: boolean;
  onToggleSidebar: () => void;
  pageTitle: string;
  breadcrumbs: string[];
}) {
  const [theme, setTheme] = usePref(PREF_THEME, "light");
  const [language] = usePref(PREF_LANGUAGE, "en");
  const onToggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  return (
    <header
      className="gecko-header"
      role="banner"
      style={{ position: "sticky", top: 0, zIndex: 30, background: "var(--gecko-bg-surface)" }}
    >
      <button
        className="gecko-btn gecko-btn-ghost gecko-btn-icon gecko-btn-sm"
        onClick={onToggleSidebar}
        title="Toggle sidebar"
      >
        <Icon name="menu" size={18} />
      </button>

      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <nav className="gecko-breadcrumb" aria-label="Breadcrumb" style={{ fontSize: 11 }}>
          {breadcrumbs.map((b, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span className="gecko-breadcrumb-sep" />}
              {i === breadcrumbs.length - 1 ? (
                <span className="gecko-breadcrumb-current" style={{ fontSize: 11 }}>{b}</span>
              ) : (
                <span className="gecko-breadcrumb-item" style={{ fontSize: 11 }}>{b}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--gecko-text-primary)" }}>
          {pageTitle}
        </div>
      </div>

      <div className={styles.tools}>
        <DepotPicker />
        <ContainerSearch />
      </div>

      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
        <Link
          href="/settings/language"
          className="gecko-btn gecko-btn-ghost gecko-btn-sm gecko-text-secondary"
          title="Language"
        >
          <Icon name="globe" size={14} /> {language.toUpperCase()}
        </Link>
        <button
          className="gecko-btn gecko-btn-ghost gecko-btn-icon gecko-btn-sm"
          onClick={onToggleTheme}
          title="Toggle theme"
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
        </button>
      </div>
    </header>
  );
}

// ─── AppShell ─────────────────────────────────────────────────────────────────

interface AppShellProps {
  children: React.ReactNode;
}

/** Lets a page through by the route table (everyone, while role-based access is off). */
function RouteGuard({ children }: AppShellProps) {
  const router = useRouter();
  const path = usePathname() ?? "/";
  const open = routeAllowed(path);
  const row = rowFor(path);
  const fallback = !open && row?.path === path ? row.fallback : undefined;

  useEffect(() => {
    if (fallback) router.replace(fallback);
  }, [fallback, router]);

  if (open) return <>{children}</>;
  if (fallback) return null;
  return (
    <EmptyState
      variant="not-found"
      icon="lock"
      title="You do not have permission for this."
      primary={{ label: "Go to dashboard", href: LANDING }}
    />
  );
}

export function AppShell({ children }: AppShellProps) {
  const [collapsedPref, setCollapsedPref] = usePref(PREF_COLLAPSED, "0");
  const collapsed = collapsedPref === "1";
  const pathname = usePathname();
  const { pageTitle, breadcrumbs } = useNavMatch(pathname);

  useEffect(() => {
    if (typeof document !== "undefined" && pageTitle) {
      document.title = `${pageTitle} · Gecko M&R`;
    }
  }, [pageTitle]);

  return (
    <>
      <div
        className="gecko-app"
        style={{ position: "relative", minHeight: "100vh", background: "var(--gecko-bg-subtle)" }}
      >
        <Sidebar collapsed={collapsed} />
        <div
          className={`gecko-main ${collapsed ? "gecko-main-collapsed" : ""}`}
          style={{
            marginLeft: collapsed
              ? "var(--gecko-sidebar-width-collapsed)"
              : "var(--gecko-sidebar-width)",
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Header
            collapsed={collapsed}
            onToggleSidebar={() => setCollapsedPref(collapsed ? "0" : "1")}
            pageTitle={pageTitle}
            breadcrumbs={breadcrumbs}
          />
          <main
            className="gecko-content"
            style={{ flex: 1, padding: "var(--gecko-space-6)", overflowX: "auto" }}
          >
            <RouteGuard>{children}</RouteGuard>
          </main>
        </div>
      </div>
    </>
  );
}
