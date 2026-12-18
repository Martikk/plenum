"use client";
import { RecordPicker } from "./record-picker";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  apiEnabled,
  collaboration,
  useSync,
  type SharedEntry,
} from "@/lib/api";
import { useStore, PERSONAS } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { fmtDateTime } from "@/lib/logic";

async function local(item?: SharedEntry) {
  return new Promise<SharedEntry[]>((resolve, reject) => {
    const req = indexedDB.open("plenum-demo-office", 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore("items", { keyPath: "id" });
      store.createIndex("revision", ["root", "revision"], { unique: true });
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("items", item ? "readwrite" : "readonly"),
        store = tx.objectStore("items");
      if (item) store.add(item);
      const items = store.getAll();
      tx.oncomplete = () => {
        db.close();
        resolve(items.result);
      };
      tx.onabort = () => {
        db.close();
        reject(
          new Error(
            "Storage full or revision already exists. Refresh and retry.",
          ),
        );
      };
    };
  });
}
export function SharedOffice({
  scope,
  docs = false,
}: {
  scope?: string;
  docs?: boolean;
}) {
  const can = useCan()("office.records");
  const s = useStore(),
    sync = useSync();
  const [assigned,markAssigned]=useState<string[]>([]);
  const me = sync.user?.email ?? PERSONAS[s.persona].label;
  const key = "plenum:seen:" + sync.tenant?.id + ":" + me;
  const [link, linkTo] = useState("Company");
  const [entries, setEntries] = useState<SharedEntry[]>([]),
    [seen, setSeen] = useState<string[]>([]);
  const [q, setQ] = useState(""),
    [selected, setSelected] = useState(""),
    [filter, setFilter] = useState(scope || ""),
    [unread, setUnread] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!can) return;
    try {
      const items = await (apiEnabled ? collaboration.list() : local());
      setEntries(items);
      setSeen(JSON.parse(localStorage.getItem(key) || "[]"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [can, key]);
  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("office-refresh", refresh);
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("office-refresh", refresh);
    };
  }, [load]);
  if (!can) return <p>Office access required.</p>;
  const scopes = new Map<string, string>([
    ["Company", "Company"],
    ...s.orgs.map(
      (o) => ["Org " + o.id, "Customer · " + o.name] as [string, string],
    ),
    ...s.contracts.map(
      (c) => ["Contract " + c.id, "Contract #" + c.id] as [string, string],
    ),
    ...s.invoices.map(
      (x) => ["Invoice " + x.id, "Invoice #" + x.id] as [string, string],
    ),
    ...s.profiles.map(
      (x) => ["Profile " + x.id, "PM · " + x.name] as [string, string],
    ),
    ...s.people
      .filter((x) => !x.anonymizedAt)
      .map((x) => ["Person " + x.id, "Person · " + x.name] as [string, string]),
    ...s.issues.map(
      (x) => ["Issue " + x.id, "Issue · " + x.title] as [string, string],
    ),
    ...s.projects.map((p) => ["Project " + p.id, p.name] as [string, string]),
    ...s.workOrders.map(
      (w) => [w.kind + " " + w.id, w.kind + " #" + w.id] as [string, string],
    ),
    ...s.buildings.map((b) => ["Building " + b.id, b.name] as [string, string]),
    ...s.equipment.map(
      (e) => ["Equipment " + e.id, e.tag + " · " + e.type] as [string, string],
    ),
  ]);
  const revisions = new Map(
    entries
      .filter((x) => x.category === "file")
      .map((x) => ["Revision " + x.id, x]),
  );
  for (const [key, x] of revisions)
    scopes.set(
      key,
      x.title +
        " · Rev " +
        x.revision +
        " · " +
        (scopes.get(x.scope) || x.scope),
    );
  const origin = (x: SharedEntry) => revisions.get(x.scope)?.scope || x.scope;
  const list = entries
    .filter(
      (x) =>
        x.category === (docs ? "file" : "post") &&
        (!filter ||
          filter === x.scope ||
          filter === origin(x) ||
          (scope?.startsWith("Project ") &&
            s.projects
              .find((p) => "Project " + p.id === scope)
              ?.woIds.some(
                (id) => origin(x) === "WO " + id || origin(x) === "QO " + id,
              ))),
    )
    .sort((a, b) => b.created.localeCompare(a.created));
  const groups = new Map<string, SharedEntry[]>();
  for (const x of list) {
    const group = groups.get(x.root) || [];
    group.push(x);
    groups.set(x.root, group);
  }
  const mark = (items: SharedEntry[]) => {
    const next = Array.from(new Set([...seen, ...items.map((x) => x.id)]));
    setSeen(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  const groupsShown = [...groups.values()].filter(
    (g) =>
      (!unread || g.some((x) => !seen.includes(x.id))) &&
      g.some((x) =>
        [x.title, x.body, x.author, x.scope, scopes.get(x.scope)]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      ),
  );
  const save = async (form: HTMLFormElement, group?: SharedEntry[]) => {
    setError("");
    setBusy(true);
    try {
      const fields = new FormData(form),
        id = crypto.randomUUID(),
        parent = group?.[0],
        file = fields.get("file") as File | null;
      const row: SharedEntry = {
        id,
        root: parent?.root || id,
        scope:
          parent?.scope || String(fields.get("scope") || scope || "Company"),
        category: docs ? "file" : "post",
        author: me,
        created: new Date().toISOString(),
        title: (
          file?.name ||
          parent?.title ||
          String(fields.get("title") || "")
        ).trim(),
        body: String(fields.get("body") || "").trim(),
      };
      if (!row.title || (!docs && !row.body))
        throw Error("Enter a subject and message.");
      if (file) {
        if (!file.size || file.size > 4194304 || file.name.length > 240)
          throw Error(
            "Choose a file up to 4 MB with a name under 241 characters.",
          );
        row.revision = (parent?.revision || 0) + 1;
        row.data = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result).split(",")[1]);
          r.onerror = () => reject(r.error);
          r.readAsDataURL(file);
        });
      }
      if (apiEnabled) await collaboration.add(row);
      else await local(row);
      form.reset();
      setQ("");
      setUnread(false);
      if (!scope) {
        setFilter("");
        linkTo("Company");
      }
      await load();
      setSelected(row.root);
      mark([row, ...(group || [])]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const download = async (x: SharedEntry) => {
    try {
      const data = x.data ?? (await collaboration.content(x.id)).data;
      const href = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))], {
          type: "application/octet-stream",
        }),
      );
      const a = document.createElement("a");
      a.href = href;
      a.download = x.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const composer = (group?: SharedEntry[]) => (
    <form
      className="flex gap-2 flex-wrap items-center"
      onSubmit={(e) => {
        e.preventDefault();
        void save(e.currentTarget, group);
      }}
    >
      {!scope && !group && (
        <RecordPicker
          name="scope"
          label="Link to"
          records={scopes}
          value={link}
          onChange={linkTo}
        />
      )}
      {docs ? (
        <input
          required
          name="file"
          type="file"
          aria-label={group ? "New revision" : "New document"}
          className="max-w-full"
        />
      ) : (
        !group && (
          <input
            required
            name="title"
            className="field"
            maxLength={240}
            placeholder="Discussion subject"
            aria-label="Discussion subject"
          />
        )
      )}
      <textarea
        name="body"
        required={!docs}
        maxLength={5000}
        aria-label={docs ? "Revision note" : group ? "Reply" : "Message"}
        placeholder={
          docs
            ? "Revision note"
            : group
              ? "Write a reply"
              : "Write to the office team"
        }
        className="field min-h-16"
      />
      <button disabled={busy} className="btn btn-primary">
        {docs
          ? group
            ? "Upload revision"
            : "Upload document"
          : group
            ? "Reply"
            : "Start discussion"}
      </button>
    </form>
  );
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-lg mr-auto">
          {docs ? "Document library" : scope ? "Discussion" : "Inbox"}
        </h2>
        <span className="label">
          {apiEnabled ? "Office only" : "Local demo · this browser"}
        </span>
        <button
          className="btn btn-sm"
          onClick={() => {
            setError("");
            void load();
          }}
        >
          Refresh
        </button>
      </div>
      <details className="card p-3">
        <summary className="cursor-pointer font-medium text-primary">
          {docs ? "+ Add document" : "+ New discussion"}
        </summary>
        <div className="pt-3">{composer()}</div>
      </details>
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          className="field flex-1 min-w-40"
          aria-label="Search office"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            docs ? "Search files and revision notes" : "Search conversations"
          }
        />
        {!scope && (
          <select
            className="field !w-44"
            aria-label="Filter records"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              linkTo(e.target.value || "Company");
            }}
          >
            <option value="">All records</option>
            {Array.from(new Set(entries.map((e) => e.scope))).map((v) => (
              <option key={v} value={v}>
                {scopes.get(v) || v}
              </option>
            ))}
          </select>
        )}
        {!docs && (
          <>
            <button
              className="btn"
              aria-pressed={unread}
              onClick={() => setUnread(!unread)}
            >
              {unread ? "Show all" : "Unread"} (
              {list.filter((x) => !seen.includes(x.id)).length})
            </button>
            <button className="btn" onClick={() => mark(groupsShown.flat())}>
              Mark shown read
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!groupsShown.length && (
        <p className="p-3 text-ink-2">
          {q || (filter && !scope) || unread
            ? "No matches."
            : docs
              ? "Add the first document to start its revision history."
              : "Start a discussion to keep decisions with this work."}
        </p>
      )}
      {groupsShown.map((g) => {
        const x = g[0],
          open = selected === x.root;
        return (
          <article key={x.root} className="card p-3 space-y-2">
            <button
              className="text-left w-full"
              aria-expanded={open}
              onClick={() => {
                setSelected(open ? "" : x.root);
                mark(g);
              }}
            >
              <div className="flex justify-between gap-2">
                <strong className="break-all">
                  {g.some((t) => !seen.includes(t.id)) ? "● " : ""}
                  {x.title}
                </strong>
                <span className="text-primary shrink-0">
                  {docs ? "Rev " + x.revision : g.length + " messages"}{" "}
                  {open ? "▴" : "▾"}
                </span>
              </div>
              <div className="label">
                {scopes.get(x.scope) || x.scope} · {x.author} ·{" "}
                {fmtDateTime(x.created)}
              </div>
            </button>
            {open && (
              <>
                {can&&PERSONAS[s.persona].personId&&<button className="btn btn-sm" disabled={assigned.includes(String(x.id))} onClick={()=>{
                  const scope=origin(x);
                  s.saveTask({text:(scope+" · "+x.title).slice(0,200),assigneeId:PERSONAS[s.persona].personId,done:false,...(/^(WO|QO) /.test(scope)?{woId:Number(scope.split(" ")[1])}:{})});
                  markAssigned(prev=>[...prev,String(x.id)])
                }}>{assigned.includes(String(x.id))?"Added to my tasks":"Add to my tasks"}</button>}
                {revisions.has(x.scope) && (
                  <button
                    className="btn btn-sm"
                    onClick={() => download(revisions.get(x.scope)!)}
                  >
                    Download referenced revision
                  </button>
                )}
                {/^(WO|QO) /.test(origin(x)) && (
                  <Link
                    className="text-primary block"
                    href={"/work-orders/view?id=" + origin(x).split(" ")[1]}
                  >
                    Open work record →
                  </Link>
                )}
                {origin(x).startsWith("Project ") && (
                  <Link
                    href={"/projects?id=" + origin(x).split(" ")[1]}
                    className="text-primary"
                  >
                    Open project
                  </Link>
                )}
                {(docs ? g : [...g].reverse()).map((m) => (
                  <div key={m.id} className="py-2 border-t border-line">
                    <span className="label">
                      {m.author} · {fmtDateTime(m.created)}
                    </span>
                    {docs && (
                      <button
                        className="block text-primary break-all"
                        onClick={() => download(m)}
                      >
                        Download revision {m.revision} · {m.title}
                      </button>
                    )}
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    {docs && <RevisionTools file={m} />}
                  </div>
                ))}
                {composer(g)}
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}

export function OfficeLinks({ scope }: { scope: string }) {
  const can = useCan();
  const [mode, setMode] = useState("");
  if (!can("office.records")) return null;
  return (
    <section className="card p-3 space-y-2">
      <div className="flex gap-2 items-center flex-wrap">
        <span className="label mr-auto">Office team</span>
        {["Documents", "Discussion"].map((v) => (
          <button
            type="button"
            key={v}
            className={"btn btn-sm " + (mode === v ? "btn-primary" : "")}
            aria-pressed={mode === v}
            onClick={() => setMode(mode === v ? "" : v)}
          >
            {v}
          </button>
        ))}
      </div>
      {mode && (
        <SharedOffice
          key={scope + mode}
          docs={mode === "Documents"}
          scope={scope}
        />
      )}
    </section>
  );
}

function RevisionTools({ file }: { file: SharedEntry }) {
  const [chat, toggle] = useState(false);
  const [preview, show] = useState("");
  const [error, warn] = useState("");
  useEffect(
    () => () => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const ext = file.title.toLowerCase().split(".").pop() || "";
  const type: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    txt: "text/plain",
    csv: "text/plain",
  };
  async function open() {
    if (preview) {
      show("");
      return;
    }
    try {
      const bytes = Uint8Array.from(
        atob(file.data ?? (await collaboration.content(file.id)).data),
        (c) => c.charCodeAt(0),
      );
      show(
        type[ext] === "text/plain"
          ? new TextDecoder().decode(bytes.slice(0, 50000))
          : URL.createObjectURL(new Blob([bytes], { type: type[ext] })),
      );
      warn("");
    } catch {
      warn("Preview unavailable. Download this revision to inspect it.");
    }
  }
  return (
    <div className="space-y-2 mt-2">
      <div className="flex flex-wrap gap-2">
        {Object.hasOwn(type, ext) && (
          <button className="btn btn-sm" onClick={open}>
            {preview ? "Close preview" : "Preview"}
          </button>
        )}
        <button
          className="btn btn-sm"
          aria-expanded={chat}
          onClick={() => toggle(!chat)}
        >
          Discuss revision {file.revision}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {preview &&
        (type[ext] === "text/plain" ? (
          <pre className="whitespace-pre-wrap break-all max-h-80 overflow-auto">
            {preview}
          </pre>
        ) : ext === "pdf" ? (
          <iframe className="w-full h-96" title={file.title} src={preview} />
        ) : (
          <div
            role="img"
            aria-label={file.title}
            className="h-80 bg-contain bg-center bg-no-repeat"
            style={{ backgroundImage: "url(" + preview + ")" }}
          />
        ))}
      {chat && <SharedOffice scope={"Revision " + file.id} />}
    </div>
  );
}
