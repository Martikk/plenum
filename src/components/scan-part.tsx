import { useState } from "react";
type Detector = new () => {
  detect: (img: ImageBitmap) => Promise<{ rawValue: string }[]>;
};
export function ScanPart({ onScan }: { onScan: (sku: string) => void }) {
  const [message, set] = useState("");
  return (
    <>
      <label className="btn !h-10 cursor-pointer focus-within:ring-2">
        Scan part
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const Reader = (window as Window & { BarcodeDetector?: Detector })
              .BarcodeDetector;
            if (!Reader)
              return set("Scanning unavailable here. Enter the SKU manually.");
            set("Reading barcode…");
            try {
              const image = await createImageBitmap(file);
              try {
                const hits = await new Reader().detect(image);
                const code = hits[0]?.rawValue.trim();
                if (
                  hits.length !== 1 ||
                  !code ||
                  code.length > 100 ||
                  /[\x00-\x1f]/.test(code) ||
                  code.includes("://")
                )
                  return set("Photograph one part barcode or type the SKU.");
                onScan(code);
                set("Check the SKU and quantity before adding.");
              } finally {
                image.close();
              }
            } catch {
              set("Unable to read this photo. Enter the SKU manually.");
            }
          }}
        />
      </label>
      {message && (
        <span role="status" className="text-xs text-ink-2">
          {message}
        </span>
      )}
    </>
  );
}
