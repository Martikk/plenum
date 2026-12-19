// Registry data and media remain local. Folder access is optional and scoped to the signed-in account.
export const archiveTypes = {
  wo: "Work Order",
  invoice: "Invoice",
  equipment: "Equipment",
  building: "Building",
  org: "Organization",
  contract: "Contract",
  project: "Project",
  person: "Person",
  profile: "Profile",
  part: "Part",
  time: "Time",
} as const;
export type ArchiveKind = keyof typeof archiveTypes;
export interface ArchiveRow {
  entityId: string;
  entityType: string;
  historyId: string;
  name: string;
  archive?: [string, string];
  sha256?: string;
  size?: number;
  type?: string;
}
export type ArchiveIndex = Map<string, ArchiveRow[]>;

export function indexRegistry(text: string): ArchiveIndex {
  const index: ArchiveIndex = new Map();
  const seen = new Set<string>();
  for (const line of text.trim().split(/\r?\n/)) {
    const r = JSON.parse(line);
    if (
      !r ||
      typeof r.entityType !== "string" ||
      typeof r.name !== "string" ||
      !/^\d+$/.test(r.entityId) ||
      !/^\d+$/.test(r.historyId) ||
      seen.has(String(r.historyId))
    )
      throw Error("Invalid archive record.");
    seen.add(String(r.historyId));
    if (r.status === "synced") {
      if (
        !Array.isArray(r.archive) ||
        !/^Allied-\d{4}\.zip$/.test(r.archive[0]) ||
        typeof r.archive[1] !== "string" ||
        /[/\\\0]/.test(r.archive[1]) ||
        typeof r.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(r.sha256) ||
        !r.archive[1].startsWith(r.sha256.slice(0, 16) + "_") ||
        !Number.isSafeInteger(r.size) ||
        r.size <= 0 ||
        typeof r.type !== "string"
      )
        throw Error("Invalid file reference.");
    } else if (r.status !== "missing_path" || r.archive)
      throw Error("Incomplete registry.");
    const key = r.entityType + ":" + r.entityId;
    if (!index.has(key)) index.set(key, []);
    index.get(key)!.push(r);
  }
  return index;
}

export function forRecord(index: ArchiveIndex, kind: ArchiveKind, id: number) {
  return index.get(archiveTypes[kind] + ":" + id) ?? [];
}

export function dropboxFolder(raw: string) {
  try {
    const url = new URL(raw.trim());
    if (
      url.origin === "https://www.dropbox.com" &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith("/scl/fo/")
    )
      return url.href;
  } catch {
    /* Invalid input. */
  }
  return null;
}

export async function verifyMedia(file: Blob, row: ArchiveRow) {
  if (file.size !== row.size)
    throw Error("The file size does not match the archive.");
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
  );
  if (
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("") !==
    row.sha256
  )
    throw Error("File verification failed. Check the selected folder or file.");
  const type = row.type ?? "";
  const safe =
    /^(image\/(jpeg|png|webp)|video\/(mp4|quicktime|3gpp)|application\/pdf)$/.test(
      type,
    );
  return file.slice(0, file.size, safe ? type : "application/octet-stream");
}

// Allied's ZIPs use STORE, no ZIP64 or archive comments. Read only the directory,
// one local header and the requested payload. Never unpack other entries.
export async function readStoredEntry(zip: Blob, row: ArchiveRow) {
  const invalid = "Select the matching original ZIP or the extracted file.";
  const read = async (offset: number, length: number) => {
    if (offset < 0 || offset + length > zip.size) throw Error(invalid);
    return new DataView(await zip.slice(offset, offset + length).arrayBuffer());
  };
  const tail = await read(zip.size - 22, 22);
  const length = tail.getUint32(12, true);
  if (tail.getUint32(0, true) !== 0x06054b50 || length > 16_000_000)
    throw Error(invalid);
  const directory = await read(tail.getUint32(16, true), length);
  const decoder = new TextDecoder();
  for (let p = 0; p + 46 <= length;) {
    if (directory.getUint32(p, true) !== 0x02014b50) throw Error(invalid);
    const n = directory.getUint16(p + 28, true);
    const end = p + 46 + n;
    if (end > length) throw Error(invalid);
    if (
      decoder.decode(new Uint8Array(directory.buffer, p + 46, n)) ===
      row.archive?.[1]
    ) {
      if (
        directory.getUint16(p + 10, true) !== 0 ||
        directory.getUint32(p + 20, true) !== row.size ||
        directory.getUint32(p + 24, true) !== row.size
      )
        throw Error(invalid);
      const offset = directory.getUint32(p + 42, true);
      const header = await read(offset, 30);
      if (header.getUint32(0, true) !== 0x04034b50) throw Error(invalid);
      const start =
        offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
      return verifyMedia(zip.slice(start, start + row.size), row);
    }
    p =
      end +
      directory.getUint16(p + 30, true) +
      directory.getUint16(p + 32, true);
  }
  throw Error(invalid);
}

export async function readOriginal(
  root: FileSystemDirectoryHandle,
  row: ArchiveRow,
) {
  if (!row.archive) throw Error("No source file.");
  const [zip, entry] = row.archive;
  let file: File;
  try {
    const folder = await root.getDirectoryHandle(zip.slice(0, -4));
    file = await (await folder.getFileHandle(entry)).getFile();
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "NotFoundError")) throw e;
    const fallback = await (await root.getFileHandle(zip)).getFile();
    return readStoredEntry(fallback, row);
  }
  return verifyMedia(file, row);
}

export function archiveGroups(
  index: ArchiveIndex,
  kind: ArchiveKind,
  id: number,
  related?: { invoices: number[]; parts: number[]; times: number[] },
) {
  const groups = new Map<string, ArchiveRow[]>();
  function add(key: ArchiveKind, ids: number[]) {
    const rows = Array.from(new Set(ids)).flatMap((n) =>
      forRecord(index, key, n),
    );
    if (rows.length) groups.set(archiveTypes[key], rows);
  }
  add(kind, [id]);
  if (kind === "wo" && related) {
    add("invoice", related.invoices);
    add("part", related.parts);
    add("time", related.times);
  }
  return Array.from(groups.entries());
}
