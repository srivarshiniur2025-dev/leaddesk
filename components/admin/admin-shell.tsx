"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AdminRefreshProvider, useAdminRefreshAction } from "@/components/admin/admin-refresh";
import { SignOutButton } from "@/components/admin/sign-out-button";
import { AmbientBackground } from "@/components/ui/ambient-background";
import {
  ActivityIcon,
  ChartColumnIcon,
  ClockIcon,
  LayoutDashboardIcon,
  MenuIcon,
  PanelLeftIcon,
  SettingsIcon,
  SquaresIcon,
  UsersIcon,
  WebhookIcon,
  XMarkIcon,
} from "@/components/ui/icons";
import { Logo } from "@/components/ui/logo";
import {
  ADMIN_ANALYTICS_PATH,
  ADMIN_AUTOMATIONS_PATH,
  ADMIN_HOME_PATH,
  ADMIN_JOBS_PATH,
  ADMIN_LEADS_PATH,
  ADMIN_OPERATIONS_PATH,
  ADMIN_SETTINGS_PATH,
  ADMIN_WEBHOOKS_PATH,
} from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: ADMIN_HOME_PATH, icon: LayoutDashboardIcon },
      { label: "Leads", href: ADMIN_LEADS_PATH, icon: UsersIcon },
      { label: "Analytics", href: ADMIN_ANALYTICS_PATH, icon: ChartColumnIcon },
    ],
  },
  {
    label: "Automation",
    items: [
      { label: "Automations", href: ADMIN_AUTOMATIONS_PATH, icon: SquaresIcon },
      { label: "Webhooks", href: ADMIN_WEBHOOKS_PATH, icon: WebhookIcon },
      { label: "Scheduled Jobs", href: ADMIN_JOBS_PATH, icon: ClockIcon },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Operations", href: ADMIN_OPERATIONS_PATH, icon: ActivityIcon },
      { label: "Settings", href: ADMIN_SETTINGS_PATH, icon: SettingsIcon },
    ],
  },
] as const;

const PAGE_META: Record<string, { title: string; crumbs: { href?: string; label: string }[] }> = {
  [ADMIN_HOME_PATH]: { title: "Overview", crumbs: [{ label: "Overview" }] },
  [ADMIN_LEADS_PATH]: {
    title: "Leads",
    crumbs: [{ href: ADMIN_HOME_PATH, label: "Overview" }, { label: "Leads" }],
  },
  [ADMIN_ANALYTICS_PATH]: {
    title: "Analytics",
    crumbs: [{ href: ADMIN_HOME_PATH, label: "Overview" }, { label: "Analytics" }],
  },
  [ADMIN_AUTOMATIONS_PATH]: {
    title: "Automations",
    crumbs: [{ href: ADMIN_HOME_PATH, label: "Overview" }, { label: "Automations" }],
  },
  [ADMIN_WEBHOOKS_PATH]: {
    title: "Webhooks",
    crumbs: [
      { href: ADMIN_HOME_PATH, label: "Overview" },
      { href: ADMIN_AUTOMATIONS_PATH, label: "Automations" },
      { label: "Webhooks" },
    ],
  },
  [ADMIN_JOBS_PATH]: {
    title: "Scheduled Jobs",
    crumbs: [
      { href: ADMIN_HOME_PATH, label: "Overview" },
      { href: ADMIN_AUTOMATIONS_PATH, label: "Automations" },
      { label: "Scheduled Jobs" },
    ],
  },
  [ADMIN_OPERATIONS_PATH]: {
    title: "Operations",
    crumbs: [{ href: ADMIN_HOME_PATH, label: "Overview" }, { label: "Operations" }],
  },
  [ADMIN_SETTINGS_PATH]: {
    title: "Settings",
    crumbs: [{ href: ADMIN_HOME_PATH, label: "Overview" }, { label: "Settings" }],
  },
};

function pageMeta(pathname: string) {
  if (pathname.startsWith(`${ADMIN_LEADS_PATH}/`)) {
    return {
      title: "Lead details",
      crumbs: [
        { href: ADMIN_HOME_PATH, label: "Overview" },
        { href: ADMIN_LEADS_PATH, label: "Leads" },
        { label: "Lead details" },
      ],
    };
  }
  return PAGE_META[pathname] ?? { title: "Admin", crumbs: [{ label: "Admin" }] };
}

function isActive(pathname: string, href: string) {
  if (href === ADMIN_HOME_PATH) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          {!collapsed && (
            <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ops-muted">
              {group.label}
            </p>
          )}
          <ul className="space-y-0.5">
            {group.items.map(({ label, href, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[13px] transition-colors duration-150",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-focus",
                      collapsed && "justify-center px-0",
                      active
                        ? "ops-nav-active font-medium text-white"
                        : "text-ops-secondary hover:bg-ops-alt hover:text-ops-ink",
                    )}
                  >
                    <Icon className={cn("size-[18px] shrink-0", active ? "text-white" : "text-ops-muted")} />
                    <span className={cn(collapsed && "sr-only")}>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarFooter({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="border-t border-ops-line p-4">
      <Link
        href={ADMIN_SETTINGS_PATH}
        className={cn("mb-3 flex items-center gap-2.5 px-1", collapsed && "justify-center")}
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full border border-ops-line bg-ops-alt text-xs font-semibold text-ops-accent"
        >
          A
        </span>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-sm font-medium text-ops-ink">Administrator</p>
            <p className="truncate text-xs text-ops-secondary">Signed in</p>
          </div>
        )}
        {collapsed && <span className="sr-only">Administrator settings</span>}
      </Link>
      <SignOutButton collapsed={collapsed} className="[&>button]:w-full" />
    </div>
  );
}

function AdminHeader({
  title,
  crumbs,
  onOpenMenu,
  menuOpen,
}: {
  title: string;
  crumbs: { href?: string; label: string }[];
  onOpenMenu: () => void;
  menuOpen: boolean;
}) {
  const refresh = useAdminRefreshAction();

  return (
    <header className="sticky top-0 z-20 border-b border-ops-line-subtle bg-ops-deep/70 backdrop-blur-xl">
      <div className="flex min-h-16 items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-expanded={menuOpen}
          aria-controls="admin-mobile-menu"
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-ops-secondary hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-focus lg:hidden"
        >
          {menuOpen ? <XMarkIcon className="size-5" /> : <MenuIcon className="size-5" />}
          <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
        </button>
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-ops-ink">{title}</p>
          <nav aria-label="Breadcrumb" className="hidden text-xs text-ops-secondary sm:block">
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={ADMIN_HOME_PATH} className="hover:text-ops-ink">
                  Admin
                </Link>
              </li>
              {crumbs.map((crumb) => (
                <li key={crumb.label} className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-ops-muted">
                    /
                  </span>
                  {crumb.href ? (
                    <Link href={crumb.href} className="hover:text-ops-ink">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page" className="text-ops-ink">
                      {crumb.label}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {refresh && (
            <button
              type="button"
              onClick={refresh}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-ops-line px-3 text-sm font-medium text-ops-ink hover:bg-ops-alt focus-visible:outline-2 focus-visible:outline-ops-focus"
            >
              Refresh
            </button>
          )}
          <Link
            href={ADMIN_SETTINGS_PATH}
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-ops-secondary hover:bg-ops-alt hover:text-ops-ink"
          >
            Profile
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Sidebar layout for signed-in admin pages. Only render it after the session is verified. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const meta = pageMeta(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  function toggleCollapsed() {
    setCollapsed((value) => !value);
  }

  return (
    <AdminRefreshProvider>
      <div className="relative flex min-h-dvh flex-1 bg-ops-canvas text-ops-ink">
        <AmbientBackground />
        <aside
          className={cn(
            "relative z-10 hidden shrink-0 flex-col border-r border-ops-line-subtle bg-[linear-gradient(180deg,#111739_0%,#0d152d_100%)] lg:sticky lg:top-0 lg:flex lg:h-dvh",
            collapsed ? "w-[72px]" : "w-[208px]",
          )}
        >
          <div className="flex h-16 items-center justify-between gap-2 border-b border-ops-line px-3">
            <Link href={ADMIN_HOME_PATH} className="min-w-0" aria-label="Admin overview">
              {collapsed ? (
                <span className="flex size-8 items-center justify-center rounded-[10px] bg-[image:var(--gradient-primary)] text-[11px] font-semibold text-white">
                  LD
                </span>
              ) : (
                <Logo />
              )}
            </Link>
            <button
              type="button"
              onClick={toggleCollapsed}
              className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-ops-secondary hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-focus"
              aria-pressed={collapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <PanelLeftIcon className="size-5" />
            </button>
          </div>
          <SidebarNav collapsed={collapsed} />
          <SidebarFooter collapsed={collapsed} />
        </aside>

        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          <AdminHeader
            title={meta.title}
            crumbs={meta.crumbs}
            menuOpen={menuOpen}
            onOpenMenu={() => setMenuOpen((open) => !open)}
          />

          {menuOpen && (
            <div id="admin-mobile-menu" className="border-b border-ops-line-subtle bg-[#111739] lg:hidden">
              <SidebarNav collapsed={false} onNavigate={() => setMenuOpen(false)} />
              <SidebarFooter collapsed={false} />
            </div>
          )}

          <main className="flex-1 px-4 py-6 sm:px-7">
            <div className="ops-enter mx-auto w-full max-w-[1280px]">{children}</div>
          </main>
        </div>
      </div>
    </AdminRefreshProvider>
  );
}
