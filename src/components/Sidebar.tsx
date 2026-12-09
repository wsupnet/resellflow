"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import CurrencyToggle from "./CurrencyToggle";
import { PRIMARY, MORE, isActive, SignOutIcon, CollapseIcon, ExpandIcon, type NavItem } from "./navItems";

/**
 * Left-side menu, used when Settings → Preferences → Menu layout is "Sidebar".
 * Collapses to an icon strip; the choice is kept in a cookie so the server
 * renders it the same way on the next page load (no jump). Desktop only —
 * phones get the top bar's ☰ menu instead.
 */
export default function Sidebar({
  email,
  isAdmin,
  currency,
  showToggle = true,
  initialCollapsed = false,
  version
}: {
  email: string;
  isAdmin: boolean;
  currency: "USD" | "JPY";
  showToggle?: boolean;
  initialCollapsed?: boolean;
  version?: string;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `sidebar=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  }

  const link = (l: NavItem) => {
    const active = isActive(l, pathname);
    return (
      <Link
        key={l.href}
        href={l.href}
        title={collapsed ? l.label : undefined}
        aria-label={collapsed ? l.label : undefined}
        aria-current={active ? "page" : undefined}
        className={clsx(
          "flex items-center gap-3 rounded-lg py-2 text-sm font-medium",
          collapsed ? "justify-center px-0" : "px-3",
          active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"
        )}
      >
        {l.icon}
        {!collapsed && <span className="truncate">{l.label}</span>}
      </Link>
    );
  };

  return (
    <aside
      className={clsx(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white md:flex",
        collapsed ? "w-16" : "w-56"
      )}
    >
      <div className={clsx("flex h-14 items-center", collapsed ? "justify-center" : "px-4")}>
        <Link href="/" className="text-lg font-bold text-brand-700" title="ResellFlow">
          {collapsed ? "RF" : "ResellFlow"}
        </Link>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
        {PRIMARY.map(link)}
        <div className="my-2 border-t border-slate-200" />
        {MORE.map(link)}
      </nav>

      <div className="space-y-2 border-t border-slate-200 px-2 py-3">
        {showToggle && (
          <div className={clsx("flex", collapsed ? "justify-center" : "px-1")}>
            <CurrencyToggle current={currency} />
          </div>
        )}
        {!collapsed && (
          <div className="truncate px-1 text-xs text-slate-500" title={email}>
            {email}
            {isAdmin ? " · admin" : ""}
          </div>
        )}
        {version && (
          <Link
            href="/settings/whats-new"
            title="What's new"
            className={clsx("block text-xs text-slate-400 hover:text-brand-600", collapsed ? "text-center" : "px-1")}
          >
            {collapsed ? `v${version}` : `What's new · v${version}`}
          </Link>
        )}
        <form action="/api/auth/logout" method="post">
          <button
            title={collapsed ? "Sign out" : undefined}
            aria-label="Sign out"
            className={clsx("flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium text-slate-600 hover:bg-slate-100", collapsed ? "justify-center" : "px-3")}
          >
            {SignOutIcon}
            {!collapsed && <span>Sign out</span>}
          </button>
        </form>
        <button
          type="button"
          onClick={toggle}
          title={collapsed ? "Expand menu" : "Collapse menu"}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          aria-expanded={!collapsed}
          className={clsx("flex w-full items-center gap-3 rounded-lg py-2 text-sm font-medium text-slate-500 hover:bg-slate-100", collapsed ? "justify-center" : "px-3")}
        >
          {collapsed ? ExpandIcon : CollapseIcon}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
