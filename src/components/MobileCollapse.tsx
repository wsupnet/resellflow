"use client";

import { useState } from "react";

/**
 * Collapses a tall entry form on narrow screens so the list below is reachable
 * without scrolling past it. Collapsed by default below `from`; from that width
 * up the toggle disappears and the content is always shown, since the form and
 * the list sit side by side there and there's nothing to scroll past.
 */
// Full class names so Tailwind keeps them.
const WIDE = {
  lg: { toggle: "lg:hidden", body: "hidden lg:block" },
  xl: { toggle: "xl:hidden", body: "hidden xl:block" },
  "2xl": { toggle: "2xl:hidden", body: "hidden 2xl:block" }
} as const;

export default function MobileCollapse({ label, from = "lg", children }: { label: string; from?: keyof typeof WIDE; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`card mb-3 flex w-full items-center justify-between py-3 text-sm font-medium text-brand-700 ${WIDE[from].toggle}`}
      >
        <span>{open ? label.replace(/^\+ /, "") : label}</span>
        <span className={`text-xs text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {/* Hidden until expanded; always visible from `from` up. */}
      <div className={open ? "block" : WIDE[from].body}>{children}</div>
    </div>
  );
}
