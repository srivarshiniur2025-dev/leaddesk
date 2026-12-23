"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MenuIcon, XMarkIcon } from "@/components/ui/icons";
import { Logo } from "@/components/ui/logo";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";
import { cn } from "@/lib/utils/cn";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#contact", label: "Contact" },
  { href: ADMIN_LOGIN_PATH, label: "Admin Login" },
] as const;

export function PublicHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 bg-transparent">
      <div className="mx-auto flex min-h-16 max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-7 lg:px-7">
        <Link
          href="/"
          className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-focus"
        >
          <Logo />
          <span className="sr-only">Home</span>
        </Link>

        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[10px] text-ops-secondary hover:bg-ops-alt hover:text-ops-ink focus-visible:outline-2 focus-visible:outline-ops-focus md:hidden"
          aria-expanded={open}
          aria-controls="public-mobile-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <XMarkIcon className="size-5" /> : <MenuIcon className="size-5" />}
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        </button>

        <nav aria-label="Site" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label }) => {
              const active =
                (href === "/" && pathname === "/") ||
                (href === ADMIN_LOGIN_PATH && pathname === ADMIN_LOGIN_PATH);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-[10px] px-3 text-[13px] transition-colors duration-150",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ops-focus",
                      active ? "font-medium text-ops-ink" : "text-ops-secondary hover:text-ops-ink",
                    )}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
            <li>
              <Link
                href="/#enquiry"
                className="ops-btn-outline-pill ml-2 inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-semibold text-white"
              >
                Get in Touch
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      {open && (
        <nav
          id="public-mobile-nav"
          aria-label="Site"
          className="border-t border-ops-line bg-ops-deep/90 px-4 py-3 backdrop-blur-xl md:hidden"
        >
          <ul className="space-y-1">
            {NAV_ITEMS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-[10px] px-3 text-[13px] text-ops-secondary hover:bg-ops-alt hover:text-ops-ink"
                >
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/#enquiry"
                onClick={() => setOpen(false)}
                className="ops-btn-outline-pill mt-2 flex min-h-11 items-center justify-center rounded-full px-4 text-[13px] font-semibold text-white"
              >
                Get in Touch
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
