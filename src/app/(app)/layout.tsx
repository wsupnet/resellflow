import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { cookies } from "next/headers";
import { readFlash } from "@/lib/flash";
import { getViewCurrency, getCurrencyPrefs } from "@/lib/money";
import Nav from "@/components/Nav";
import Sidebar from "@/components/Sidebar";
import Toaster from "@/components/Toaster";
import ThemeSync from "@/components/ThemeSync";
import TzSync from "@/components/TzSync";
import WhatsNew from "@/components/WhatsNew";
import { whatsNewFor, appVersion } from "@/lib/changelog";
import { CurrencyPrefsProvider } from "@/components/CurrencyPrefs";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const flash = await readFlash();
  const [currency, prefs] = await Promise.all([getViewCurrency(user.id), getCurrencyPrefs(user.id)]);
  const settings = await prisma.settings.findUnique({ where: { userId: user.id }, select: { theme: true, timezone: true, navLayout: true } });
  // Shown once per update (or once as a welcome for a new account).
  const seen = await prisma.user.findUnique({ where: { id: user.id }, select: { seenVersion: true } });
  const whatsNew = whatsNewFor(seen?.seenVersion ?? null);

  const side = settings?.navLayout === "side";
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  const navProps = { email: user.email, isAdmin: user.isAdmin, currency, showToggle: !prefs.single, version: appVersion() };

  const page = (
    <>
      <CurrencyPrefsProvider value={prefs}>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </CurrencyPrefsProvider>
      <Toaster flash={flash} />
      <ThemeSync theme={settings?.theme ?? "light"} />
      <TzSync needed={!settings?.timezone} />
      {whatsNew && <WhatsNew kind={whatsNew.kind} entries={whatsNew.entries} version={appVersion()} />}
    </>
  );

  // Menu layout (Settings → Preferences): a left sidebar on desktop, with the
  // top bar kept for phones; or the top bar everywhere.
  if (side) {
    return (
      <div className="min-h-screen md:flex">
        <Sidebar {...navProps} initialCollapsed={collapsed} />
        <div className="min-w-0 flex-1">
          <Nav {...navProps} mobileOnly />
          {page}
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-screen">
      <Nav {...navProps} />
      {page}
    </div>
  );
}
