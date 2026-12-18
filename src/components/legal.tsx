import Link from "next/link";
import type { ReactNode } from "react";

/** Draft legal page layout. Placeholders in [brackets] must be completed and the text reviewed by a lawyer. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="max-w-3xl mx-auto py-10 px-4 leading-relaxed">
      <Link href="/login" className="text-primary text-[13px]">← Drevark</Link>
      <h1 className="text-[26px] font-semibold tracking-tight mt-3">{title}</h1>
      <p className="text-[13px] text-ink-3 mb-4">Last updated {updated}</p>
      <div className="rounded-md p-3 mb-6 text-[13px]" style={{ background: "var(--warn-bg)", color: "var(--warn)" }} role="note">
        Draft for legal review. Text in [brackets] is a placeholder. This is not legal advice and is not in force until approved.
      </div>
      <div className="space-y-4 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2]:mt-6 [&_ul]:list-disc [&_ul]:pl-6 [&_li]:mt-1">{children}</div>
    </div>
  );
}
