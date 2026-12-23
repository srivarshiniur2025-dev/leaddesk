"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { SignOutButton } from "@/components/admin/sign-out-button";
import {
  ActivityIcon,
  ExternalLinkIcon,
  LayoutDashboardIcon,
  MenuIcon,
  UsersIcon,
  XMarkIcon,
} from "@/components/ui/icons";
import { ADMIN_HOME_PATH } from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";

export const OPERATIONS_PATH = "/admin/operations";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: ADMIN_HOME_PATH, icon: LayoutDashboardIcon },
      { label: "Leads", href: ADMIN_HOME_PATH, icon: UsersIcon },
    ],
  },
  {
    label: "System",
    items: [{ label: "Operations", href: OPERATIONS_PATH, icon: ActivityIcon }],
  },
];

function Monogram() {
  return (
    <div className="flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-[7px] bg-ops-accent text-[11px] font-semibold tracking-wide text-white"
      >
        LD
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-ops-ink">LeadDesk</span>
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="flex-1 space-y-6 px-3 py-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ops-muted">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map(({ label, href, icon: Icon }) => {
              const active = href === OPERATIONS_PATH;
              return (
                <li key={label}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent",
                      active
                        ? "bg-ops-alt font-medium text-ops-ink ring-1 ring-inset ring-ops-line"
                        : "text-ops-secondary hover:bg-ops-alt hover:text-ops-ink",
                    )}
                  >
                    <Icon className={cn("size-[18px]", active ? "text-ops-accent" : "text-ops-muted")} />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div>
        <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ops-muted">
          Public
        </p>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ops-secondary transition-colors duration-150 hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-accent"
        >
          <ExternalLinkIcon className="size-[18px] text-ops-muted" />
          Enquiry form
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
    </nav>
  );
}

function SidebarFooter() {
  return (
    <div className="border-t border-ops-line p-4">
      <div className="mb-3 flex items-center gap-2.5 px-1">
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full border border-ops-line bg-ops-alt text-xs font-semibold text-ops-accent"
        >
          A
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ops-ink">Administrator</p>
          <p className="truncate text-xs text-ops-secondary">Signed in</p>
        </div>
      </div>
      <SignOutButton className="[&>button]:w-full" />
    </div>
  );
}

interface OperationsShellProps {
  children: ReactNode;
  /** Right side of the top bar: environment, refresh time and actions. */
  topbar: ReactNode;
}

/** 240px sidebar, top bar and content area for the Operations page. */
export function OperationsShell({ children, topbar }: OperationsShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-1 bg-ops-canvas text-ops-ink">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-ops-line bg-ops-surface lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex h-16 items-center border-b border-ops-line px-6">
          <Monogram />
        </div>
        <SidebarNav />
        <SidebarFooter />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-ops-line bg-ops-surface/95 backdrop-blur-sm">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="operations-mobile-menu"
              className="cursor-pointer rounded-lg p-2 text-ops-secondary hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-accent lg:hidden"
            >
              {menuOpen ? <XMarkIcon className="size-5" /> : <MenuIcon className="size-5" />}
              <span className="sr-only">{menuOpen ? "Close menu" : "Open menu"}</span>
            </button>
            <nav aria-label="Breadcrumb" className="hidden text-sm sm:block">
              <ol className="flex items-center gap-2">
                <li>
                  <Link href={ADMIN_HOME_PATH} className="text-ops-secondary hover:text-ops-ink">
                    Admin
                  </Link>
                </li>
                <li aria-hidden="true" className="text-ops-muted">
                  /
                </li>
                <li aria-current="page" className="font-medium text-ops-ink">
                  Operations
                </li>
              </ol>
            </nav>
            <div className="ml-auto flex items-center gap-3">{topbar}</div>
          </div>

          {menuOpen && (
            <div id="operations-mobile-menu" className="border-t border-ops-line bg-ops-surface lg:hidden">
              <SidebarNav onNavigate={() => setMenuOpen(false)} />
              <SidebarFooter />
            </div>
          )}
        </header>

        <main className="flex-1 px-4 py-8 sm:px-8 lg:py-10">
          <div className="mx-auto w-full max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
