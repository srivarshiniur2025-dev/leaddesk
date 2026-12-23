import Link from "next/link";
import { ADMIN_LOGIN_PATH } from "@/lib/auth/paths";

export function PublicFooter() {
  return (
    <footer className="border-t border-ops-line-subtle bg-ops-deep/70 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-ops-secondary sm:px-7">
        <p>LeadDesk</p>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-4">
            <li>
              <Link href="/" className="hover:text-ops-ink">
                Home
              </Link>
            </li>
            <li>
              <Link href="/#how-it-works" className="hover:text-ops-ink">
                How It Works
              </Link>
            </li>
            <li>
              <Link href="/#contact" className="hover:text-ops-ink">
                Contact
              </Link>
            </li>
            <li>
              <Link href={ADMIN_LOGIN_PATH} className="hover:text-ops-ink">
                Admin Login
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
