// The app's main menu, shared by the top bar (Nav) and the left sidebar (Sidebar).

export type NavItem = { href: string; label: string; match?: string[]; icon: React.ReactNode };

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
      {children}
    </svg>
  );
}

// Most-used, day-to-day destinations.
export const PRIMARY: NavItem[] = [
  { href: "/", label: "Dashboard", icon: <Icon><path d="M3 11l9-8 9 8M5 9.5V20h5v-6h4v6h5V9.5" /></Icon> },
  { href: "/inventory", label: "Inventory", match: ["/inventory", "/lots"], icon: <Icon><path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10" /></Icon> },
  { href: "/sales", label: "Sales", icon: <Icon><path d="M3 3h8l10 10-8 8L3 11V3z" /><circle cx="7.5" cy="7.5" r="1.2" /></Icon> },
  { href: "/reports", label: "Analytics", match: ["/reports", "/insights", "/trends"], icon: <Icon><path d="M3 20h18M6 20v-6M11 20V5M16 20v-9" /></Icon> }
];

// Less-frequent destinations (under "More" in the top bar; Locations lives under Settings).
export const MORE: NavItem[] = [
  { href: "/deal-checker", label: "Deal Checker", icon: <Icon><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Icon> },
  { href: "/ledger", label: "Ledger", icon: <Icon><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4zM5 17a3 3 0 013-3h11M9 8h6" /></Icon> },
  { href: "/settings", label: "Settings", match: ["/settings", "/locations"], icon: <Icon><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></Icon> }
];

export const SignOutIcon = <Icon><path d="M15 12H4m0 0l4-4m-4 4l4 4M13 4h6v16h-6" /></Icon>;
export const CollapseIcon = <Icon><path d="M15 6l-6 6 6 6" /></Icon>;
export const ExpandIcon = <Icon><path d="M9 6l6 6-6 6" /></Icon>;

export function isActive(item: NavItem, pathname: string) {
  return (item.match ?? [item.href]).some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(p + "/")));
}
