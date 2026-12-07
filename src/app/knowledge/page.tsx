"use client";
import { useCan } from "@/lib/perms";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Pencil, Pin, Plus, Search, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDate } from "@/lib/logic";
import { Chip, Empty, Field, PageHeader } from "@/components/ui";
import type { Article } from "@/lib/types";

/** Knowledge base: procedures, site notes and project wiki pages. Office writes; techs read in the field. */
function KB() {
  const s = useStore(); const router = useRouter();
  const sp = useSearchParams(); const id = Number(sp.get("id")); const isNew = sp.get("new") === "1";
  const office = useCan()("office.records");
  const [q, setQ] = useState(""); const [tag, setTag] = useState("");
  const tags = [...new Set(s.articles.flatMap((a) => a.tags))].sort();
  if (isNew || id) {
    const a = s.articles.find((x) => x.id === id);
    if (!isNew && !a) return <Empty>Article not found. <Link className="text-primary" href="/knowledge">All articles</Link></Empty>;
    return <ArticleView key={id || "new"} a={a} startEditing={isNew} office={office} onSaved={(nid) => router.replace(`/knowledge?id=${nid}`)} onDeleted={() => router.replace("/knowledge")} />;
  }
  const qq = q.trim().toLowerCase();
  const list = s.articles.filter((a) => (!tag || a.tags.includes(tag)) && (!qq || `${a.title} ${a.body} ${a.tags.join(" ")}`.toLowerCase().includes(qq)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  return (
    <div className="space-y-4 max-w-4xl">
      <PageHeader title="Knowledge base" sub="Safety procedures, site notes and project pages. Tag an article with a building's exact name and it shows on that site's work orders."
        actions={office ? <Link className="btn btn-primary" href="/knowledge?new=1"><Plus size={15} />New article</Link> : undefined} />
      <div className="card p-3 space-y-2">
        <div className="relative max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" /><input className="field !pl-8" placeholder="Search titles and text" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="flex flex-wrap gap-1.5"><Chip active={!tag} onClick={() => setTag("")}>All</Chip>{tags.map((t) => <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? "" : t)} count={s.articles.filter((a) => a.tags.includes(t)).length}>{t}</Chip>)}</div>
      </div>
      <div className="card divide-y divide-line">
        {list.map((a) => (
          <Link key={a.id} href={`/knowledge?id=${a.id}`} className="block px-4 py-3 hover:bg-sunken">
            <div className="font-medium flex items-center gap-1.5">{a.pinned && <Pin size={13} className="text-ink-3" />}{a.title}</div>
            <div className="text-ink-2 text-[13px] truncate">{a.body}</div>
            <div className="text-[12px] text-ink-3 mt-0.5">{a.tags.join(" · ")}{a.tags.length ? " · " : ""}updated {fmtDate(a.updatedAt)} by {a.updatedBy}</div>
          </Link>))}
        {!list.length && <p className="p-4 text-ink-3">No articles match.</p>}
      </div>
    </div>
  );
}

function ArticleView({ a, startEditing, office, onSaved, onDeleted }: { a?: Article; startEditing: boolean; office: boolean; onSaved: (id: number) => void; onDeleted: () => void }) {
  const s = useStore();
  const [edit, setEdit] = useState(startEditing);
  const [f, setF] = useState({ title: a?.title ?? "", body: a?.body ?? "", tags: (a?.tags ?? []).join(", "), pinned: !!a?.pinned });
  const save = () => { const id = s.saveArticle({ id: a?.id, title: f.title.trim(), body: f.body, tags: [...new Set(f.tags.split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20), pinned: f.pinned }); setEdit(false); onSaved(id); };
  return (
    <div className="max-w-3xl space-y-3">
      <Link href="/knowledge" className="inline-flex items-center gap-1 text-ink-2 hover:text-ink"><ArrowLeft size={15} />Knowledge base</Link>
      {edit ? (
        <div className="card p-4 space-y-3">
          <Field label="Title *"><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Text"><textarea className="field min-h-64 font-[inherit]" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="Steps, site details, contacts… Line breaks are kept." /></Field>
          <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-end">
            <Field label="Tags (comma separated)" hint="Use a building's exact name to show this on its work orders"><input className="field" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} placeholder="safety, HVAC, The Larchway" /></Field>
            <label className="inline-flex items-center gap-1.5 pb-2"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />Pin to top</label>
          </div>
          <div className="flex gap-2"><button className="btn btn-primary" disabled={!f.title.trim()} onClick={save}><Check size={14} />Save</button>{a && <button className="btn" onClick={() => setEdit(false)}>Cancel</button>}</div>
        </div>
      ) : a && (
        <article className="card p-5">
          <div className="flex items-start gap-3">
            <h1 className="text-[22px] font-semibold tracking-tight flex-1">{a.title}</h1>
            {office && <><button className="btn btn-sm" onClick={() => setEdit(true)}><Pencil size={13} />Edit</button>
              <button className="btn btn-ghost btn-sm" aria-label="Delete article" onClick={() => { if (confirm("Delete this article?")) { s.removeArticle(a.id); onDeleted(); } }}><Trash2 size={14} /></button></>}
          </div>
          <div className="text-[12.5px] text-ink-3 mb-4">{a.tags.join(" · ")}{a.tags.length ? " · " : ""}updated {fmtDate(a.updatedAt)} by {a.updatedBy}</div>
          <div className="whitespace-pre-wrap leading-relaxed">{a.body}</div>
        </article>
      )}
    </div>
  );
}

export default function Page() { return <Suspense><KB /></Suspense>; }
