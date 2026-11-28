"use client";
import { QuickDateInput } from "@/components/wave6";
import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { Plus, Trash2, ListTodo } from "lucide-react";
import { PERSONAS, useStore } from "@/lib/store";
import { fmtDate } from "@/lib/logic";

/** Tasks & reminders. `woId` → tasks on that record; `mine` → tasks assigned to the current user. */
export function Tasks({ woId, mine, title = "Tasks" }: { woId?: number; mine?: boolean; title?: string }) {
  const s = useStore();
  const me = PERSONAS[s.persona]?.personId;
  const staff = s.people.filter((p) => p.kind === "staff");
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ text: "", assigneeId: me ?? staff[0].id, due: "" });
  const [showDone, setShowDone] = useState(false);
  const list = s.tasks.filter((t) => (woId ? t.woId === woId : true) && (mine ? t.assigneeId === me : true) && (showDone || !t.done))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const doneCount = s.tasks.filter((t) => (woId ? t.woId === woId : true) && (mine ? t.assigneeId === me : true) && t.done).length;
  const who = (id: number) => s.people.find((p) => p.id === id)?.name ?? "—";

  return (
    <section className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold inline-flex items-center gap-1.5"><ListTodo size={15} className="text-ink-3" />{title}</h2>
        {doneCount > 0 && <button className="text-[12px] text-ink-3 hover:text-ink" onClick={() => setShowDone(!showDone)}>{showDone ? "Hide done" : `Show done (${doneCount})`}</button>}
      </div>
      {list.length === 0 && <p className="text-ink-3 text-[13px] mb-2">{mine ? "Nothing on your list." : "No open tasks."}</p>}
      <ul className="space-y-1.5 mb-2">
        {list.map((t) => {
          const overdue = !t.done && t.due && t.due < today;
          return (
            <li key={t.id} className="flex items-start gap-2 text-[13.5px] group">
              <input type="checkbox" className="mt-1" checked={t.done} onChange={(e) => s.saveTask({ ...t, done: e.target.checked })} aria-label="Done" />
              <span className="flex-1 min-w-0">
                <span className={clsx(t.done && "line-through text-ink-3")}>{t.text}</span>
                <span className="block text-[12px] text-ink-3">
                  {!mine && <>{who(t.assigneeId)} · </>}
                  {t.due ? <span style={overdue ? { color: "var(--danger)", fontWeight: 500 } : undefined}>{overdue ? "overdue " : "due "}{fmtDate(t.due + "T12:00")}</span> : "no due date"}
                  {!woId && t.woId && <> · <Link className="text-primary num" href={`/work-orders/view?id=${t.woId}`}>#{t.woId}</Link></>}
                </span>
              </span>
              <button className="opacity-0 group-hover:opacity-100 text-ink-3 hover:text-ink" aria-label="Delete task" onClick={() => s.removeTask(t.id)}><Trash2 size={13} /></button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-1.5 items-center">
        <input className="field !py-1 flex-1 min-w-40" placeholder={woId ? "Add a task or reminder…" : "Add a reminder…"} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && f.text.trim()) { s.saveTask({ text: f.text.trim(), assigneeId: f.assigneeId, due: f.due || undefined, done: false, woId }); setF({ ...f, text: "" }); } }} />
        {!mine && <select className="field !w-auto !py-1" value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: Number(e.target.value) })} aria-label="Assignee">{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
        <QuickDateInput label="Due date" value={f.due} onChange={(d) => setF({ ...f, due: d })} />
        <button className="btn btn-sm" disabled={!f.text.trim()} onClick={() => { s.saveTask({ text: f.text.trim(), assigneeId: mine ? me! : f.assigneeId, due: f.due || undefined, done: false, woId }); setF({ ...f, text: "" }); }}><Plus size={13} />Add</button>
      </div>
    </section>
  );
}
