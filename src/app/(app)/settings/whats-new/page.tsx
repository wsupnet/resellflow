import { requireUser } from "@/lib/auth";
import { getChangelog } from "@/lib/changelog";
import { SectionTitle } from "@/components/ui";
import ChangelogText from "@/components/ChangelogText";

export const dynamic = "force-dynamic";

/** Every release from CHANGELOG.md, newest first: short titles, click one for its details. */
export default async function WhatsNewSettings() {
  await requireUser();
  const entries = getChangelog();
  return (
    <div className="card">
      <SectionTitle tip="What changed in each update, newest first. Click a change to read more.">What&apos;s new</SectionTitle>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-500">No release notes found.</p>
      ) : (
        <div className="space-y-5">
          {entries.map((e, n) => (
            <section key={e.version}>
              <h3 className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
                Version {e.version}
                {e.date && <span className="font-normal text-slate-400">· {e.date}</span>}
                {n === 0 && <span className="pill bg-brand-50 text-brand-700">current</span>}
              </h3>
              <ul className="space-y-0.5 text-sm">
                {e.items.map((it, i) =>
                  it.title ? (
                    <li key={i}>
                      <details className="group">
                        <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded px-1 py-0.5 text-slate-700 hover:bg-slate-100">
                          <span className="mr-1.5 inline-block text-slate-400 transition group-open:rotate-90">›</span>
                          {it.title}
                        </summary>
                        <p className="mb-2 ml-5 mt-1 text-slate-600">
                          <ChangelogText text={it.text} />
                        </p>
                      </details>
                    </li>
                  ) : (
                    <li key={i} className="ml-5 px-1 py-0.5 text-slate-600">
                      <ChangelogText text={it.text} />
                    </li>
                  )
                )}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
