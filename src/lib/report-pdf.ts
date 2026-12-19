import { PDFDocument } from "pdf-lib";
import type { MaterialEntry } from "./types";
import { money2, ymd } from "./logic";
export async function reportPdf(
  name: string,
  title: string,
  subtitle: string,
  items: string[],
  images: File[] = [],
  download = true,
) {
  const pdf = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  canvas.width = 1584;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  let y = 0;
  const line = (v: string, size = 15, bold = false, color = "#1a3347") => {
    ctx.fillStyle = color;
    ctx.font = (bold ? "bold " : "") + size + "px Arial";
    ctx.fillText(v, 54, y, 680);
    y += size + 9;
  };
  function start() {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 792, 1024);
    ctx.fillStyle = "#154e78";
    ctx.fillRect(0, 0, 792, 9);
    y = 62;
    line(title, 24, true);
    line(subtitle, 14, false, "#336b92");
    y += 22;
  }
  async function finish() {
    y = 980;
    line(
      "Drevark   /   " +
        ymd(new Date()) +
        "       •       " +
        (pdf.getPageCount() + 1),
      13,
    );
    const img = await pdf.embedPng(canvas.toDataURL("image/png"));
    pdf
      .addPage([612, 792])
      .drawImage(img, { x: 0, y: 0, width: 612, height: 792 });
  }
  start();
  for (const item of items) {
    const bold = item.startsWith("# ");
    ctx.font = (bold ? "bold " : "") + "15px Arial";
    const words = item.replace(/^# /, "").split(/\s+/);
    let row = "";
    for (const w of [...words, ""]) {
      if (!w || ctx.measureText(row + " " + w).width > 670) {
        if (y > 925) {
          await finish();
          start();
        }
        if (row) line(row, 15, bold, bold ? "#125d91" : "#253c4b");
        row = w;
      } else row += (row ? " " : "") + w;
    }
    y += 6;
  }
  await finish();
  for (const [i, f] of images.entries()) {
    const img = await createImageBitmap(f);
    start();
    line("Site photo " + (i + 1), 16, true);
    const factor = Math.min(680 / img.width, 750 / img.height);
    ctx.drawImage(img, 54, y, img.width * factor, img.height * factor);
    img.close();
    await finish();
  }
  const file = new File(
    [new Uint8Array(await pdf.save())],
    name.replace(/[^a-zA-Z0-9-]/g, "-") + ".pdf",
    { type: "application/pdf" },
  );
  if (!download) return file;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return file;
}
export function supplierPdf(
  vendor: string,
  ref: string,
  wo: number,
  rows: MaterialEntry[],
  download = true,
) {
  const total = rows.reduce(
    (a, m) => a + Math.round((m.unitCost || 0) * m.qty * 100),
    0,
  );
  return reportPdf(
    "PO-" + ref,
    "Purchase order   /   " + ref,
    vendor + "   ·   Work order #" + wo + "   ·   CAD",
    [
      "# Items ordered",
      ...rows.map(
        (m, i) =>
          i +
          1 +
          ". " +
          m.item +
          "   |   " +
          (m.qty > 0 ? m.qty + " × " : "Confirm quantity · ") +
          (!m.unitCost
            ? "Price pending"
            : money2(m.unitCost) + " = " + money2(m.qty * m.unitCost)) +
          (m.eta ? "   |   ETA " + m.eta : ""),
      ),
      "# " +
        (rows.some((m) => !m.unitCost || !m.qty)
          ? "Provisional subtotal"
          : "Subtotal") +
        " before tax   " +
        money2(total / 100),
      "Please reference this purchase order on delivery slips and invoices.",
    ],
    [],
    download,
  );
}
