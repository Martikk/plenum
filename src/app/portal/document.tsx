import { useState } from "react";
import { FileText, Check, ExternalLink, Download } from "lucide-react";
import { files, portal } from "@/lib/api";

export function SharedDocument({
  file,
  customer,
  done,
}: {
  file: { name: string; id: number; approved?: boolean; mime: string };
  customer: boolean;
  done: () => void;
}) {
  const [open, setOpen] = useState(false),
    [src, url] = useState(""),
    [busy, wait] = useState(false),
    [err, error] = useState(""),
    [approved, accept] = useState(false);
  const accepted = file.approved || approved;
  const pdf = file.mime === "application/pdf";
  async function review() {
    if (open || src) {
      setOpen(!open);
      return;
    }
    wait(true);
    error("");
    try {
      url(await files.url(file.id, true));
      setOpen(true);
    } catch {
      error("Could not load this file. Please try again.");
    } finally {
      wait(false);
    }
  }
  async function approve() {
    wait(true);
    error("");
    try {
      await portal.approveFile(file.id);
      accept(true);
      done();
    } catch (e) {
      error((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="portal-doc">
      <div className="flex gap-3 items-center flex-wrap">
        <FileText className="text-primary shrink-0" size={20} />
        <strong className="flex-1 min-w-32">{file.name}</strong>
        {accepted && (
          <span
            className="flex items-center gap-1 text-sm"
            style={{ color: "var(--s-complete)" }}
          >
            <Check size={16} />
            Approved
          </span>
        )}
        <button
          className="btn btn-sm no-print"
          disabled={busy}
          aria-expanded={open}
          onClick={review}
        >
          {open
            ? "Close file"
            : busy
              ? "Loading…"
              : accepted || !customer
                ? "View file"
                : "Review file"}
        </button>
      </div>
      {open && (
        <div className="mt-3 space-y-3 no-print">
          {pdf ? (
            <iframe
              title={file.name}
              className="w-full h-[52vh] rounded-md"
              src={src + "#view=FitH&navpanes=0"}
            />
          ) : file.mime.startsWith("image/") ? (
            <img src={src} alt={file.name} className="max-h-96 mx-auto" />
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {(pdf || /^image\/(png|jpeg|webp|gif)$/.test(file.mime)) && (
              <a
                className="btn btn-sm"
                target="_blank"
                rel="noopener noreferrer"
                href={src}
              >
                <ExternalLink size={14} />
                Open separately
              </a>
            )}
            <a className="btn btn-sm" download={file.name} href={src}>
              <Download size={14} />
              Download
            </a>
          </div>
          {customer && !accepted && (
            <div className="flex flex-wrap gap-3 items-center justify-between border-t border-line pt-3">
              <span className="flex-1 min-w-40">
                I have reviewed and approve <strong>{file.name}</strong>.
              </span>
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={approve}
              >
                <Check size={16} />
                Approve file
              </button>
            </div>
          )}
        </div>
      )}
      {err && (
        <p role="alert" className="text-sm" style={{ color: "var(--danger)" }}>
          {err}
        </p>
      )}
    </div>
  );
}
