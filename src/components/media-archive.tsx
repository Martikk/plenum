"use client";

import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { FolderOpen, Download, FileText } from "lucide-react";
import { useSync, apiEnabled } from "@/lib/api";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import {
  dropboxFolder,
  archiveGroups,
  indexRegistry,
  readOriginal,
  readStoredEntry,
  verifyMedia,
  type ArchiveIndex,
  type ArchiveKind,
  type ArchiveRow,
} from "@/lib/media-archive";

import { savedFolder, type ArchiveFolder } from "@/lib/archive-folder";

type Connection = { index: ArchiveIndex; root?: FileSystemDirectoryHandle };
const useArchive = create<{ connection?: Connection; link?: string }>(
  () => ({}),
);
function disconnect() {
  useArchive.setState({}, true);
}
if (typeof window !== "undefined") {
  useSync.subscribe((s, prev) => {
    if (
      !s.user ||
      s.user.email !== prev.user?.email ||
      s.user.role !== prev.user.role ||
      s.tenant?.id !== prev.tenant?.id ||
      s.offline
    )
      disconnect();
  });
  useStore.subscribe((s, prev) => {
    if (s.perms !== prev.perms && !s.perms?.includes("office.records"))
      disconnect();
  });
}

export function useArchiveConnected() {
  return useArchive((s) => !!s.connection);
}

export function MediaArchive({ kind, id }: { kind: ArchiveKind; id: number }) {
  const account = useSync((s) => JSON.stringify([s.tenant?.id, s.user?.email]));
  const office = useCan()("office.records");
  const allowed = useSync(
    (s) =>
      apiEnabled &&
      s.ready &&
      !s.offline &&
      !s.must2fa &&
      s.tenant?.slug === "allied-plumbing" &&
      !s.tenant.testCopy &&
      !!s.user &&
      s.user.role !== "customer" &&
      s.user.role !== "tech",
  );
  const connection = useArchive((s) => s.connection);
  if (!office || !allowed || !id) return null;
  return connection ? (
    <RecordMedia
      account={account}
      key={account + kind + id}
      kind={kind}
      id={id}
      connection={connection}
    />
  ) : (
    <ConnectArchive key={account} account={account} />
  );
}

function FolderLink() {
  const link = useArchive((s) => s.link);
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState("");
  const url = dropboxFolder(value);
  if (link)
    return (
      <a
        className="btn btn-sm"
        href={link}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open Dropbox folder
      </a>
    );
  return edit ? (
    <div className="flex flex-wrap gap-2 items-center">
      <input
        aria-label="Dropbox folder link"
        type="url"
        autoComplete="off"
        className="border border-line rounded p-2"
        placeholder="Paste a Dropbox folder link"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        className="btn btn-sm"
        disabled={!url}
        onClick={() => url && useArchive.setState({ link: url })}
      >
        Use in this tab
      </button>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => {
          setValue("");
          setEdit(false);
        }}
      >
        Cancel
      </button>
    </div>
  ) : (
    <button type="button" className="btn btn-sm" onClick={() => setEdit(true)}>
      Add Dropbox folder link
    </button>
  );
}

function ConnectArchive({ account }: { account: string }) {
  const [remember, setRemember] = useState(false);
  const [saved, setSaved] = useState<ArchiveFolder>();
  useEffect(() => {
    let current = true;
    savedFolder(account)
      .then(async (handle) => {
        if (!current || !handle) return;
        setSaved(handle);
        setRemember(true);
        if ((await handle.queryPermission()) !== "granted" || !current) return;
        const file = await (
          await handle.getFileHandle("Registry.jsonl")
        ).getFile();
        if (file.size > 32_000_000) return;
        const index = indexRegistry(await file.text());
        if (current && !useArchive.getState().connection)
          useArchive.setState({ connection: { root: handle, index } });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [account]);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function connect(file?: File, previous?: ArchiveFolder) {
    setBusy(true);
    setError("");
    try {
      let root: FileSystemDirectoryHandle | undefined;
      if (!file) {
        const browser = window as Window & {
          showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
        };
        if (!browser.showDirectoryPicker)
          throw Error(
            "Use a desktop browser with folder access or choose Registry.jsonl.",
          );
        if (previous && (await previous.requestPermission()) !== "granted")
          throw Error("Permission denied");
        root = previous ?? (await browser.showDirectoryPicker());
        file = await (await root.getFileHandle("Registry.jsonl")).getFile();
      }
      if (file.name !== "Registry.jsonl" || file.size > 32_000_000)
        throw Error("Wrong registry");
      const index = indexRegistry(await file.text());
      if (!active.current) return;
      if (root && (remember || saved)) {
        try {
          await savedFolder(account, remember ? root : null);
        } catch {
          setError(
            "Could not save folder access. Turn off Remember and try again.",
          );
          return;
        }
      }
      if (active.current) useArchive.setState({ connection: { index, root } });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(
        e instanceof Error && e.message.startsWith("Use a desktop")
          ? e.message
          : "Choose the Allied archive folder containing Registry.jsonl, or select the registry file directly.",
      );
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <details className="p-3 text-[13px] border-b border-line">
      <summary className="cursor-pointer font-medium">
        Archived Files · Dropbox · Office only
      </summary>
      <p className="my-2 text-ink-2">
        Choose the synced Allied folder containing Registry.jsonl. Files open
        locally in this tab. If a folder is missing, Dropbox may download its
        ZIP.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex gap-2 items-center w-full">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Remember this folder on my private device
        </label>
        {saved && (
          <>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => connect(undefined, saved)}
            >
              Reconnect
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() =>
                savedFolder(account, null)
                  .then(() => {
                    setSaved(undefined);
                    setRemember(false);
                  })
                  .catch(() => setError("Could not forget this folder."))
              }
            >
              Forget folder
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy}
          onClick={() => connect()}
        >
          <FolderOpen size={15} />
          Connect folder
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          Choose registry only
        </button>
        <input
          hidden
          type="file"
          ref={input}
          accept=".jsonl"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void connect(file);
          }}
        />
        <FolderLink />
      </div>
      {busy && <p role="status">Reading archive…</p>}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

function RecordMedia({
  kind,
  id,
  connection,
  account,
}: {
  account: string;
  kind: ArchiveKind;
  id: number;
  connection: Connection;
}) {
  const { index, root } = connection;
  const wo = useStore((s) =>
    kind === "wo" ? s.workOrders.find((w) => w.id === id) : undefined,
  );
  const invoices = useStore((s) => s.invoices);
  const groups = archiveGroups(
    index,
    kind,
    id,
    wo
      ? {
          invoices: invoices.filter((x) => x.woId === id).map((x) => x.id),
          parts: [...wo.materials, ...wo.quotedMaterials].map((x) => x.id),
          times: [...wo.time, ...wo.quotedTime].map((x) => x.id),
        }
      : undefined,
  );
  const records = groups.flatMap(([, rows]) => rows);
  const [forgetError, setForgetError] = useState(false);
  const [row, setRow] = useState<ArchiveRow>();
  return (
    <details
      className="p-3 text-[13px] border-b border-line"
      open={records.length > 0}
    >
      <summary className="cursor-pointer font-medium">
        Archived Files ({records.length}) · Dropbox · Office only
      </summary>
      <div className="flex flex-wrap items-center gap-2 my-2">
        <span className="text-ink-3 mr-auto">
          {root?.name ?? "Registry only"}
        </span>
        <FolderLink />
        <button
          type="button"
          className="btn btn-sm"
          onClick={() =>
            savedFolder(account, null)
              .then(disconnect)
              .catch(() => {
                if (!root) disconnect();
                else setForgetError(true);
              })
          }
        >
          Disconnect and forget
        </button>
      </div>
      {forgetError && (
        <p role="alert">
          Could not forget the folder. Check browser storage permissions.
        </p>
      )}
      {!records.length && <p>No archive entries for this record.</p>}
      <div className="max-h-72 overflow-auto">
        {groups.map(([label, group]) => (
          <section key={label}>
            <h4 className="font-medium py-2">
              {label} ({group.length})
            </h4>
            {group.map((r) => (
              <button
                type="button"
                className="flex w-full items-center text-left py-2 gap-2 border-t border-line text-primary hover:underline disabled:text-ink-3"
                key={r.historyId}
                disabled={!r.archive}
                onClick={() => setRow(r)}
              >
                <FileText size={15} className="shrink-0" />
                <span className="break-all">
                  {r.name || "No source file"}
                  <small className="block text-ink-3">
                    {r.entityType} #{r.entityId} · History #{r.historyId}
                  </small>
                </span>
              </button>
            ))}
          </section>
        ))}
      </div>
      {row && (
        <Preview
          key={row.historyId}
          row={row}
          root={root}
          close={() => setRow(undefined)}
        />
      )}
    </details>
  );
}

function Preview({
  row,
  root,
  close,
}: {
  row: ArchiveRow;
  root?: FileSystemDirectoryHandle;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File>();
  const [media, setMedia] = useState<{ url: string; type: string }>();
  const [error, setError] = useState("");
  const [zip, entry] = row.archive!;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!chosen && !root) return;
    let active = true,
      url = "";
    setMedia(undefined);
    setError("");
    const load = chosen
      ? /\.zip$/i.test(chosen.name)
        ? readStoredEntry(chosen, row)
        : verifyMedia(chosen, row)
      : readOriginal(root!, row);
    load
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setMedia({ url, type: blob.type });
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof DOMException
              ? "File unavailable. Check Dropbox sync or choose the file below."
              : "Could not verify this file. Choose the matching original or ZIP.",
          );
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [chosen, root, row]);
  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-label="Archived file"
      className="m-auto rounded-xl p-5 w-[min(94vw,850px)] max-h-[90vh] backdrop:bg-black/50"
    >
      <div className="flex items-start gap-3 justify-between">
        <strong className="break-all">{row.name}</strong>
        <button type="button" className="btn btn-sm" onClick={close}>
          Close
        </button>
      </div>
      <p className="my-2 break-all text-sm">
        {zip.slice(0, -4)} / {entry}
      </p>
      {media ? (
        <>
          {media.type.startsWith("image/") && (
            <img
              src={media.url}
              alt={row.name}
              className="w-full max-h-[60vh] object-contain"
            />
          )}
          {media.type.startsWith("video/") && (
            <video controls className="w-full max-h-[60vh]" src={media.url} />
          )}
          {media.type === "application/pdf" && (
            <iframe
              title={row.name}
              className="w-full h-[60vh]"
              src={media.url}
            />
          )}
          <a className="btn mt-3" href={media.url} download={row.name}>
            <Download size={15} />
            Save original
          </a>
        </>
      ) : error || (!root && !chosen) ? (
        <>
          {error && <p role="alert">{error}</p>}
          <p className="my-2">Choose the extracted file or {zip}.</p>
          <div className="flex gap-2 flex-wrap">
            <FolderLink />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => picker.current?.click()}
            >
              Choose file or ZIP
            </button>
          </div>
          <input
            hidden
            type="file"
            ref={picker}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setChosen(file);
              e.target.value = "";
            }}
          />
        </>
      ) : (
        <p role="status">Opening and verifying file…</p>
      )}
    </dialog>
  );
}
