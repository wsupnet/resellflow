/** Changelog text with its **bold** parts shown in bold (everything else stays plain text). */
export default function ChangelogText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/).map((part, i) =>
        i % 2 ? <strong key={i} className="font-semibold text-slate-800">{part}</strong> : part
      )}
    </>
  );
}
