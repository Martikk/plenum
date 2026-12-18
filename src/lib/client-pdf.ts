import { PDFDocument } from "pdf-lib";
import { datePlus, daysBetween } from "./planning";
export type Line = { label: string; start: string; end: string; state: string };
export type Book = { label: string; file: File };
export async function clientPdf(
  title: string,
  rev: string,
  issued: string,
  lines: Line[],
  books?: Book[],
) {
  const pdf = await PDFDocument.create();
  const rows = books
    ? books.map((b) => ({ label: b.label, start: "", end: "", state: "" }))
    : lines;
  if (!rows.length) throw Error("Select at least one row.");
  const pages = Math.ceil(rows.length / 13);
  const docs: PDFDocument[] = [];
  let count = pages;
  for (const [i, b] of (books || []).entries()) {
    try {
      const d = await PDFDocument.load(await b.file.arrayBuffer());
      if (!d.getPageCount()) throw Error();
      docs.push(d);
      rows[i].state = "p. " + (count + 1);
      count += d.getPageCount();
    } catch {
      throw Error("Cannot read " + b.file.name + ". Select an unlocked PDF.");
    }
  }
  const first = rows.map((r) => r.start).sort()[0],
    last = rows
      .map((r) => r.end)
      .sort()
      .at(-1)!;
  const span = books ? 1 : daysBetween(first, last) + 1;
  if (
    !books &&
    (!Number.isFinite(span) || span < 1 || rows.some((r) => r.start > r.end))
  )
    throw Error("Check the selected dates.");
  for (let i = 0; i < pages; i++) {
    const c = document.createElement("canvas");
    c.width = 2200;
    c.height = 1700;
    const ctx = c.getContext("2d")!;
    ctx.scale(2, 2);
    const navy = "#112c42",
      blue = "#2164bd",
      slate = "#52697b",
      green = "#087966",
      amber = "#985200";
    function box(x: number, y: number, w: number, h: number, color: string) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function text(
      v: string,
      x: number,
      y: number,
      size = 14,
      color = navy,
      bold = false,
      max = 1000,
    ) {
      ctx.fillStyle = color;
      ctx.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
      if (ctx.measureText(v).width > max)
        throw Error("Shorten this client label: " + v.slice(0, 38));
      ctx.fillText(v, x, y);
    }
    box(0, 0, 1100, 850, "white");
    box(0, 0, 1100, 8, blue);
    text(
      books
        ? "OPERATIONS & MAINTENANCE   /   CONTENTS"
        : "PROJECT SCHEDULE    /    GANTT",
      44,
      58,
      15,
      blue,
      true,
    );
    text(issued, 955, 58, 15, slate);
    text(title, 44, 103, 27, navy, true, 998);
    text(rev, 44, 135, 15, slate, false, 980);
    box(44, 164, 1012, 44, navy);
    text(
      books ? "DOCUMENT  /  REVISION" : "ACTIVITY",
      58,
      191,
      13,
      "white",
      true,
    );
    if (books) text("START PAGE", 935, 191, 13, "white", true);
    else {
      text("DATES", 390, 191, 13, "white", true);
      text("STATUS", 510, 191, 13, "white", true);
      for (let n = 0; n < Math.min(span, 5); n++) {
        const d = Math.floor((n * span) / 5);
        text(
          datePlus(first, span < 5 ? n : d).slice(5),
          626 + ((span < 5 ? n : d) * 430) / span,
          191,
          12,
          "white",
        );
      }
    }
    rows.slice(i * 13, i * 13 + 13).forEach((r, j) => {
      const y = 208 + 41 * j;
      box(44, y, 1012, 41, j % 2 ? "#f2f6fa" : "#fcfdfe");
      const width = books ? 850 : 320;
      const label = r.label.replace(/\s+/g, " ").trim();
      ctx.font = "bold 14px Arial, sans-serif";
      if (ctx.measureText(label).width <= width)
        text(label, 58, y + 25, 14, navy, true, width);
      else {
        let fit = false;
        for (const size of [13, 12, 11]) {
          ctx.font = "bold " + size + "px Arial, sans-serif";
          const words = label.split(" ");
          for (let k = 1; k < words.length; k++) {
            const one = words.slice(0, k).join(" "),
              two = words.slice(k).join(" ");
            if (ctx.measureText(one).width > width) break;
            if (ctx.measureText(two).width > width) continue;
            text(one, 58, y + 17, size, navy, true, width);
            text(two, 58, y + 32, size, navy, true, width);
            fit = true;
            break;
          }
          if (fit) break;
        }
        if (!fit)
          throw Error("Shorten this client label: " + label.slice(0, 38));
      }
      if (books) {
        text(r.state, 935, y + 25);
        return;
      }
      text(r.start, 390, y + 16, 12, slate);
      text(r.end, 390, y + 31, 12, slate);
      const color =
        r.state === "Done" ? green : r.state === "On hold" ? amber : blue;
      text(r.state, 510, y + 25, 13, color, true, 105);
      for (let n = 0; n < Math.min(span, 5); n++)
        box(
          626 + ((span < 5 ? n : Math.floor((n * span) / 5)) * 430) / span,
          y,
          1,
          41,
          "#dbe5ee",
        );
      const x = 626 + (daysBetween(first, r.start) * 430) / span;
      box(
        Math.min(1051, x),
        y + 15,
        Math.max(4, ((1 + daysBetween(r.start, r.end)) * 430) / span),
        11,
        color,
      );
    });
    box(44, 770, 1012, 1, "#cedbe6");
    text(
      books
        ? "Document index   /   " + count + " pages including attachments"
        : first + "   –   " + last + "     ·     Dates inclusive",
      44,
      804,
      14,
      slate,
    );
    text(
      "Drevark     /     " + (i + 1) + " of " + (books ? count : pages),
      869,
      804,
      14,
      navy,
      true,
    );
    const img = await pdf.embedPng(c.toDataURL("image/png"));
    pdf
      .addPage([792, 612])
      .drawImage(img, { x: 0, y: 0, width: 792, height: 612 });
  }
  for (const doc of docs)
    for (const page of await pdf.copyPages(doc, doc.getPageIndices()))
      pdf.addPage(page);
  return pdf.save();
}
export async function downloadPdf(
  name: string,
  ...args: Parameters<typeof clientPdf>
) {
  const bytes = await clientPdf(...args);
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
