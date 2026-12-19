"use client";
import { useState, useEffect } from "react";
import { fieldScope, readPDF, savePDF } from "@/lib/site-queue";
import { issuePDF } from "@/lib/api";
export function SitePDF({
  site,
  event,
  hash,
  field,
  refresh,
}: {
  site: number;
  event: number;
  hash?: string;
  field: boolean;
  refresh: () => Promise<void>;
}) {
  const [note, show] = useState(""),
    [url, set] = useState(""),
    [busy, wait] = useState(false);
  const [generation,next]=useState(0);
  useEffect(()=>{
    const update=()=>next(n=>n+1)
    window.addEventListener("dv-pdfs-ready",update)
    return ()=>window.removeEventListener("dv-pdfs-ready",update)
  },[])
  useEffect(() => {
    set("");show("")
    let live = true,
      link = "";
    if (field && hash)
      readPDF(fieldScope(), site, event, hash)
        .then((entry) => {
          if (live && entry) {
            link = URL.createObjectURL(entry.blob);
            set(link);
            show("On device until " + new Date(entry.expires).toLocaleString());
          }
        })
        .catch(() => {
          if (live) show("Device storage unavailable");
        });
    return () => {
      live = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [site, event, hash, field,generation]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function save() {
    if (!hash) return;
    wait(true);
    try {
      const result = await savePDF(fieldScope(), site, event, hash);
      set(URL.createObjectURL(result.blob));
      show("On device until " + new Date(result.expires).toLocaleString());
    } catch {
      show("Could not save. Reconnect and refresh the site.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="text-sm flex flex-wrap gap-2 items-center">
      {field ? (
        hash ? (
          <>
            {url && (
              <a
                target="_blank"
                rel="noreferrer"
                className="btn"
                href={url}
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    const entry = await readPDF(
                      fieldScope(),
                      site,
                      event,
                      hash,
                    );
                    if (!entry) throw Error();
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "drawing-" + site + "-" + event + ".pdf";
                    a.click();
                  } catch {
                    show("Expired. Save this revision again.");
                    set("");
                  }
                }}
              >
                Download offline PDF
              </a>
            )}
            <button className="btn" disabled={busy} onClick={save}>
              {url ? "Refresh PDF" : "Save PDF offline"}
            </button>
          </>
        ) : (
          <span>Link only · request an offline copy from the office.</span>
        )
      ) : hash ? (
        <span>PDF issued · {hash.slice(0, 10)}</span>
      ) : (
        <label className="btn">
          Attach offline PDF
          <input
            className="sr-only"
            type="file"
            accept="application/pdf"
            disabled={busy}
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!f) return;
              if (f.type !== "application/pdf" || f.size > 12582912)
                return show("Select a PDF up to 12 MiB.");
              if (
                !confirm(
                  "Publish " +
                    f.name +
                    " to assigned crew for this drawing revision? Check the drawing number and revision first.",
                )
              )
                return;
              wait(true);
              try {
                await issuePDF(site, event, f);
                await refresh();
              } catch (ex) {
                show((ex as Error).message);
              } finally {
                wait(false);
              }
            }}
          />
        </label>
      )}
      <span role="status">{note}</span>
    </div>
  );
}
