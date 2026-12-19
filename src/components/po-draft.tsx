"use client";
import { useRef, useState, useEffect } from "react";
import { Copy, Mail, Plus, Download, X } from "lucide-react";
import { useStore, PERSONAS } from "@/lib/store";
import {
  mailStatus,
  mailLog,
  sendEmail,
  MAIL_ATTACH_LIMIT,
  type MailStatus,
  apiEnabled,
  reserveMaterialNumber,
  useSync,
} from "@/lib/api";
import { money2, supplierOrg } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import {
  emptyLine,
  pastedLines,
  parseLine,
  supplierText,
  spreadsheetText,
} from "@/lib/po-draft";
import { nextMaterialNumber, poNumber } from "@/lib/po-number";
import type { MaterialEntry, WorkOrder } from "@/lib/types";

export function PurchaseDialog({
  w,
  initial,
  line,
}: {
  w: WorkOrder;
  initial?: {item:string;quantity:string;price:string}[];
  line?: MaterialEntry;
}) {
  const [open, set] = useState(false);
  const office = useCan()("office.records");
  if (
    !office ||
    (line && !poNumber(line)) ||
    line?.status === "Taken from Truck" ||
    w.invoiceOnly ||
    (!line && w.closed)
  )
    return null;
  return (
    <>
      <button
        className={line ? "text-primary text-xs" : "btn btn-sm btn-primary"}
        onClick={() => set(true)}
      >
        {line ? (
          "Review PO"
        ) : (
          <>
            <Plus size={15} />
            {initial?"Review PO draft":"Create PO"}
          </>
        )}
      </button>
      {open && <Editor initial={initial} w={w} line={line} close={() => set(false)} />}
    </>
  );
}
function Editor({
  initial,
  w,
  line,
  close,
}: {
  w: WorkOrder;
  line?: MaterialEntry;
  initial?:{item:string;quantity:string;price:string}[];
  close: () => void;
}) {
  const el = useRef<HTMLDialogElement>(null);
  const s = useStore(),
    sync = useSync();
  const [vendor, setVendor] = useState(line?.vendor || ""),
    [rows, setRows] = useState(initial??[emptyLine()]),
    [ref, setRef] = useState(line ? poNumber(line) : "");
  const [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [copied, setCopied] = useState("");
  const [email, setEmail] = useState(() =>
    line ? supplierOrg(line, s.orgs)?.email || "" : "",
  );
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const lines = ref
    ? w.materials.filter(
        (m) => poNumber(m) === ref && (m.vendor || "") === vendor,
      )
    : [];
  const supplier = supplierOrg({ vendor }, s.orgs);
  const parsed = rows.map(parseLine);
  const [acknowledged, acknowledge] = useState("");
  const duplicateKey = JSON.stringify([vendor, rows]);
  const normalize = (text: string) =>
    text.trim().toLowerCase().replace(/\s+/g, " ");
  const repeated = rows.filter(
    (l, i) =>
      normalize(l.item) &&
      (rows.slice(0, i).some((r) => normalize(r.item) === normalize(l.item)) ||
        w.materials.some(
          (m) =>
            m.qty > 0 &&
            normalize(m.item) === normalize(l.item) &&
            (!m.vendor || normalize(m.vendor) === normalize(vendor)),
        )),
  );
  const valid =
    !!vendor.trim() &&
    rows.length > 0 &&
    parsed.every(Boolean) &&
    (!repeated.length || acknowledged === duplicateKey);
  const preview = ref ? lines : parsed;
  const pending = preview.some((m) => !m?.unitCost || !m.qty);
  const amount =
    preview.reduce(
      (sum, l) => sum + Math.round((l?.unitCost || 0) * (l?.qty || 0) * 100),
      0,
    ) / 100;
  const message = supplierText(ref, lines);
  const blocked = !!(
    apiEnabled &&
    (sync.pending ||
      sync.failed.length ||
      sync.offline ||
      sync.queued ||
      sync.previewAt)
  );
  const address = email.trim();
  const [newVendor, changeVendor] = useState("");
  const [provider, setProvider] = useState<MailStatus["provider"]>();
  const [review, confirmMail] = useState("");
  const [receipt, showReceipt] = useState("");
  const subject = "Purchase order #" + ref;
  useEffect(() => {
    if (!apiEnabled || !ref) return;
    let live = true;
    Promise.all([mailStatus(), mailLog(w.id)])
      .then(([status, history]) => {
        if (!live) return;
        setProvider(status.provider);
        const prior = history.find(
          (h) =>
            h.kind === "purchase" &&
            h.subject === subject &&
            h.status === "sent",
        );
        if (prior)
          showReceipt(
            "Already sent to " +
              prior.recipients.join(", ") +
              " · " +
              new Date(prior.at).toLocaleString(),
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ref, w.id, subject]);
  const verified = /^[^\s@,;?<>]+@[^\s@,;?<>]+\.[^\s@,;?<>]+$/.test(address);
  const fingerprint = JSON.stringify([
    ref,
    vendor,
    address,
    message,
    provider,
    lines.map((m) => m.eta),
  ]);
  async function deliver() {
    if (
      !provider ||
      busy ||
      blocked ||
      !verified ||
      review !== fingerprint ||
      receipt
    )
      return;
    lock(true);
    fail("");
    try {
      const file = await (
        await import("@/lib/report-pdf")
      ).supplierPdf(vendor, ref, w.id, lines, false);
      if (file.size > MAIL_ATTACH_LIMIT)
        throw Error("PDF exceeds 8 MB. Download and share it separately.");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(Error("Could not read PO PDF."));
        reader.readAsDataURL(file);
      });
      const result = await sendEmail({
        kind: "purchase",
        woId: w.id,
        subject,
        body: message,
        to: [address],
        purchaseRef: ref,
        vendor,
        expectedProvider: provider,
        purchaseLines: lines.map((m) => [
          m.id,
          m.item,
          m.qty,
          m.unitCost,
          m.eta,
        ]),
        attachments: [{ name: file.name, mime: file.type, data }],
      });
      if (result.status === "failed")
        throw Error(result.error || "Delivery failed.");
      const outcome =
        result.status === "sent"
          ? "Sent to "
          : "Recorded only. No email sent to ";
      showReceipt(outcome + address + " · " + file.name);
      s.logEmail(w.id, outcome + address + " · " + subject + " · PDF");
    } catch (e) {
      fail((e as Error).message + " Check mail history before retrying.");
    } finally {
      lock(false);
      confirmMail("");
    }
  }
  const mail =
    "mailto:" +
    encodeURIComponent(address) +
    "?subject=" +
    encodeURIComponent("Purchase order #" + ref) +
    "&body=" +
    encodeURIComponent(message);
  const ordered = lines.some(
    (m) =>
      m.received ||
      m.vendorInvoice ||
      m.reconciledAt ||
      m.paidByCard ||
      m.qty <= 0 ||
      (m.status &&
        m.status !== "Tech to Order" &&
        m.status !== "Office to Order"),
  );
  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      fail("");
    } catch {
      fail("Select the text below to copy it manually.");
    }
  }
  function insert(text: string, i: number) {
    try {
      const batch = pastedLines(text),
        next = [
          ...rows.slice(0, i),
          ...batch,
          ...rows.slice(
            i +
              (rows[i]?.item || rows[i]?.price || rows[i]?.quantity !== "1"
                ? 0
                : 1),
          ),
        ];
      if (next.length > 100) throw Error("Add up to 100 lines at a time.");
      setRows(next);
      fail("");
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function save() {
    if (!valid || busy) return;
    lock(true);
    fail("");
    try {
      const reserved = await reserveMaterialNumber();
      const state = useStore.getState(),
        current = state.workOrders.find((x) => x.id === w.id);
      if (
        !current ||
        current.closed ||
        current.voided ||
        current.invoiceOnly ||
        current.kind !== "WO"
      )
        throw Error("Reopen the work order before adding a PO.");
      const ids = new Set(
        state.workOrders.flatMap((j) => j.materials.map((m) => m.id)),
      );
      const id = reserved ?? nextMaterialNumber(ids);
      if (
        reserved &&
        (ids.has(id) ||
          state.workOrders.some((j) =>
            j.materials.some((m) => poNumber(m) === String(id)),
          ))
      )
        throw Error("Number already in use. Retry for a new number.");
      ids.add(id);
      const items: MaterialEntry[] = parsed.map((l, i) => ({
        ...l!,
        type: "Parts",
        vendor: vendor.trim(),
        vendorOrgId: supplier?.id,
        personId: PERSONAS[state.persona]?.personId,
        id: i ? nextMaterialNumber(ids) : id,
        orderRef: String(id),
        status: "Office to Order",
        createdAt: new Date().toISOString(),
      }));
      state.updateWO(w.id, { materials: [...current.materials, ...items] });
      if (
        !useStore
          .getState()
          .workOrders.find((j) => j.id === w.id)
          ?.materials.some((m) => m.id === id)
      )
        throw Error(
          "This job cannot accept changes. Check the accounting period.",
        );
      setVendor(vendor.trim());
      setRef(String(id));
      setEmail(supplier?.email || "");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to save this PO.");
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      ref={el}
      aria-label="Supplier purchase order"
      className="purchase-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <datalist id="po-vendors">
        {s.orgs
          .filter((o) => o.category === "Supplier")
          .map((o) => (
            <option key={o.id} value={o.name} />
          ))}
      </datalist>
      <header className="flex items-center justify-between gap-3 border-b border-line p-4">
        <div>
          <small>Work order #{w.id}</small>
          <h2 className="text-lg font-semibold">
            {ref ? "PO #" + ref : "New purchase order"}
          </h2>
        </div>
        <button
          className="btn btn-ghost"
          aria-label="Close purchase order"
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="p-4 space-y-4">
        {!ref ? (
          <fieldset disabled={busy} className="space-y-3">
            <label className="block">
              Supplier
              <input
                autoFocus
                className="field"
                list="po-vendors"
                value={vendor}
                placeholder="Find or type a supplier"
                onChange={(e) => setVendor(e.target.value)}
              />
            </label>

            <p className="text-ink-2">
              Paste Excel columns or email lines like 2 x Valve @ $12 into Item.
              Leave unknown prices blank.
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                try {
                  const text = await navigator.clipboard.readText();
                  insert(
                    text,
                    rows.at(-1)?.item ||
                      rows.at(-1)?.price ||
                      rows.at(-1)?.quantity !== "1"
                      ? rows.length
                      : rows.length - 1,
                  );
                } catch {
                  fail(
                    "Clipboard unavailable. Select Item and paste with Ctrl+V or ⌘V.",
                  );
                }
              }}
            >
              Paste rows
            </button>
            <div className="po-rows">
              <b>Item</b>
              <b>Qty</b>
              <b>Cost · CAD</b>
              <span />
              {rows.map((row, i) => (
                <div key={i} className="contents">
                  {(["item", "quantity", "price"] as const).map((k) => (
                    <input
                      className="field min-w-0"
                      aria-label={k + " " + (i + 1)}
                      key={k}
                      inputMode={k === "item" ? "text" : "decimal"}
                      placeholder={
                        k === "item"
                          ? "Part or description"
                          : k === "price"
                            ? "Optional"
                            : "Qty"
                      }
                      value={row[k]}
                      onChange={(e) => {
                        setRows(
                          rows.map((v, j) =>
                            j === i ? { ...v, [k]: e.target.value } : v,
                          ),
                        );
                        fail("");
                      }}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData("text");
                        if (
                          k !== "item" ||
                          !/[\t\n]|^\s*\d+(?:\.\d+)?\s+[x×]\s+/i.test(text)
                        )
                          return;
                        e.preventDefault();
                        insert(text, i);
                      }}
                    />
                  ))}
                  <button
                    className="btn btn-ghost !px-1"
                    aria-label={"Remove item " + (i + 1)}
                    onClick={() =>
                      setRows(
                        rows.length === 1
                          ? [emptyLine()]
                          : rows.filter((_, j) => j !== i),
                      )
                    }
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
            <button
              className="btn btn-sm"
              disabled={rows.length >= 100}
              onClick={() => setRows([...rows, emptyLine()])}
            >
              + Add line
            </button>
            {parsed.some((r, i) => !r && rows[i].item) && (
              <p role="alert">
                Check quantities and unit costs. Use positive numbers or zero
                with up to two decimals for prices.
              </p>
            )}
          </fieldset>
        ) : lines.some((m) => m.status === "On hold") ? (
          <div role="alert" className="space-y-2">
            <strong>Ordering paused · PO #{ref}</strong>
            {lines
              .filter((m) => m.status === "On hold")
              .map((m) => (
                <p key={m.id}>
                  {m.item} · {m.note || "Confirm with the technician."}
                </p>
              ))}
            <p>
              Check each held line in Actual materials and update its status
              before issuing this order.
            </p>
          </div>
        ) : lines.length ? (
          <>
            <div className="flex flex-wrap gap-2 items-center">
              <strong className="mr-auto">
                {vendor || "Supplier not set"}
              </strong>
              <button className="btn" onClick={() => copy(ref, "Number")}>
                <Copy size={14} />
                Copy number
              </button>
            </div>
            {!vendor &&
              !w.closed &&
              !w.voided &&
              lines.every(
                (m) =>
                  !m.received &&
                  !m.vendorInvoice &&
                  !m.reconciledAt &&
                  !m.paidByCard &&
                  (!m.status ||
                    m.status === "Tech to Order" ||
                    m.status === "Office to Order"),
              ) && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex-1">
                    Supplier
                    <input
                      className="field"
                      placeholder="Find or type a supplier"
                      list="po-vendors"
                      value={newVendor}
                      maxLength={200}
                      onChange={(e) => changeVendor(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={!newVendor.trim() || blocked || busy}
                    onClick={() => {
                      const name = newVendor.trim();
                      const org = supplierOrg({ vendor: name }, s.orgs);
                      s.updateMaterials(
                        lines.map((m) => ({ woId: w.id, matId: m.id })),
                        { vendor: name, vendorOrgId: org?.id },
                      );
                      setVendor(name);
                      setEmail(org?.email || "");
                      changeVendor("");
                      confirmMail("");
                      fail("");
                    }}
                  >
                    Set supplier
                  </button>
                </div>
              )}
            {lines.some((m) => m.qty === 0) && (
              <p className="text-ink-2">
                Number reserved. Enter the quantity on the material before
                placing the order.
              </p>
            )}
            <textarea
              className="field !h-40"
              aria-label="Supplier message"
              value={message}
              readOnly
              onFocus={(e) => e.target.select()}
            />
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => copy(message, "Order")}>
                <Copy size={15} />
                Copy order
              </button>
              <button
                className="btn"
                onClick={() => copy(spreadsheetText(lines), "Rows")}
              >
                Copy for Excel
              </button>
              {!w.closed &&
                !w.voided &&
                lines.length <= 100 &&
                lines.every((m) => m.type === "Parts" && m.qty >= 0) && (
                  <button
                    className="btn"
                    disabled={blocked || busy}
                    onClick={() => {
                      setRows(
                        lines.map((m) => ({
                          item: m.item,
                          quantity: String(m.qty),
                          price: m.unitCost == null ? "" : String(m.unitCost),
                        })),
                      );
                      setRef("");
                      showReceipt("");
                      confirmMail("");
                      setProvider(undefined);
                      setCopied("");
                      setEmail("");
                      fail("");
                    }}
                  >
                    Duplicate as new
                  </button>
                )}
              <button
                className="btn"
                disabled={blocked || !vendor}
                onClick={async () => {
                  try {
                    await (
                      await import("@/lib/report-pdf")
                    ).supplierPdf(vendor, ref, w.id, lines);
                  } catch (e) {
                    fail((e as Error).message);
                  }
                }}
              >
                <Download size={15} />
                PO PDF
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                disabled={busy}
                aria-label="Supplier email"
                className="field flex-1"
                type="email"
                placeholder="Supplier email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <button
                className="btn"
                disabled={
                  blocked ||
                  busy ||
                  !vendor ||
                  ordered ||
                  !!receipt ||
                  w.closed ||
                  !!w.voided ||
                  mail.length > 1900 ||
                  (!!address &&
                    !/^[^\s@,;?]+@[^\s@,;?]+\.[^\s@,;?]+$/.test(address))
                }
                onClick={() => {
                  window.location.href = mail;
                }}
              >
                <Mail size={15} />
                Open draft
              </button>
            </div>
            {receipt && <p role="status">{receipt}</p>}
            {!w.closed &&
              !w.voided &&
              vendor &&
              !ordered &&
              provider &&
              !receipt && (
                <div className="rounded-lg bg-sunken p-3 space-y-2">
                  {review === fingerprint ? (
                    <>
                      <p className="break-words">
                        <b>{vendor}</b> · {address}
                      </p>
                      <p>
                        {subject} · PDF attached · {lines.length} item(s)
                      </p>
                      <div className="flex gap-2">
                        <button
                          className="btn btn-primary"
                          disabled={busy || blocked}
                          onClick={deliver}
                        >
                          {busy
                            ? "Working…"
                            : provider === "none"
                              ? "Record only"
                              : "Send PO with PDF"}
                        </button>
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() => confirmMail("")}
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      className="btn btn-primary"
                      disabled={!verified || blocked || busy}
                      onClick={() => confirmMail(fingerprint)}
                    >
                      Review email with PDF
                    </button>
                  )}
                  <p className="text-xs">
                    {provider === "none"
                      ? "Company email is disconnected. Record only saves a log entry."
                      : "Check the supplier before sending. Mark ordered separately."}
                  </p>
                </div>
              )}
            <p className="text-ink-2 text-xs">
              {mail.length > 1900
                ? "Too long for a mail app draft. Copy the text or use the PDF."
                : "Open draft uses your mail app. Attach the PDF manually there."}
            </p>
            {blocked && (
              <p role="status">
                Waiting for sync. Check the work order before sharing.
              </p>
            )}
            {copied && <p role="status">{copied} copied</p>}
          </>
        ) : (
          <p role="alert">PO unavailable. Check sync and reopen the order.</p>
        )}
        {!ref && !!repeated.length && (
          <label className="block rounded-lg p-3 bg-sunken">
            <input
              type="checkbox"
              checked={acknowledged === duplicateKey}
              onChange={(e) =>
                acknowledge(e.target.checked ? duplicateKey : "")
              }
            />{" "}
            I checked possible duplicates on this job or in this draft:{" "}
            {[...new Set(repeated.map((x) => x.item))].join(", ")}
          </label>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="p-4 flex items-center flex-wrap gap-2 border-t border-line">
        <div className="mr-auto">
          <small>{pending ? "Provisional · " : ""}Before tax · CAD</small>
          <div className="font-semibold text-lg">{money2(amount)}</div>
        </div>
        {!ref ? (
          <button
            className="btn btn-primary"
            disabled={!valid || busy}
            onClick={save}
          >
            {busy ? "Saving…" : "Save & get PO #"}
          </button>
        ) : (
          <>
            {!w.closed && !busy && !ordered && lines.length > 0 && vendor && (
              <button
                className="btn"
                disabled={blocked || busy}
                onClick={() => {
                  s.updateMaterials(
                    lines.map((m) => ({ woId: w.id, matId: m.id })),
                    { status: "Ordered-Office" },
                  );
                  close();
                }}
              >
                Mark ordered
              </button>
            )}
            <button className="btn" disabled={busy} onClick={close}>
              Done
            </button>
          </>
        )}
      </footer>
    </dialog>
  );
}
