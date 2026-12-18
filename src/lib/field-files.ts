import { files, useSync, type FileRow } from "./api";

type Saved = {
  key: string;
  account: string;
  job: number;
  file: number;
  name: string;
  expires: number;
  blob: Blob;
};
const DAY = 86400000;
const account = () => {
  const { user, tenant } = useSync.getState();
  if (!user || !tenant) throw Error("Sign in before saving files");
  return JSON.stringify([tenant.id, user.email]);
};
export const fieldEvent = "plenum-field-files";
export const changed = () => window.dispatchEvent(new Event(fieldEvent));
async function run<T>(
  action: (s: IDBObjectStore) => IDBRequest<T>,
  write = false,
) {
  const db = await new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open("plenum-field-downloads", 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore("files", { keyPath: "key" });
      s.createIndex("account", "account");
      s.createIndex("expires", "expires");
    };
    r.onerror = () => no(r.error);
    r.onsuccess = () => yes(r.result);
  });
  try {
    return await new Promise<T>((yes, no) => {
      const tx = db.transaction("files", write ? "readwrite" : "readonly");
      const r = action(tx.objectStore("files"));
      tx.oncomplete = () => yes(r.result);
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function downloads() {
  const owner = account();
  const expired = await run((s) =>
    s.index("expires").getAllKeys(IDBKeyRange.upperBound(Date.now())),
  );
  for (const key of expired) await run((s) => s.delete(key), true);
  const list: Saved[] = await run((s) => s.index("account").getAll(owner));
  return list.filter((r) => r.expires > Date.now() && r.account === account());
}
export async function forget(key: string) {
  await run((s) => s.delete(key), true);
  changed();
}
export async function saveFile(job: number, file: FileRow) {
  const owner = account();
  if (
    file.wo_id !== job ||
    !/^image\/(jpeg|png|webp|heic)$|^application\/pdf$/i.test(file.mime)
  )
    throw Error("Select a job photo or PDF");
  const blob = await files.downloadBlob(file.id);
  if (owner !== account() || blob.size !== Number(file.size) || !blob.size)
    throw Error("Cannot verify the saved file");
  const data: Saved = {
    account: owner,
    key: JSON.stringify([owner, job, file.id]),
    file: file.id,
    job,
    name: file.name,
    blob,
    expires: Date.now() + DAY,
  };
  await run((s) => s.put(data), true);
  changed();
}
export async function packJobs(
  ids: number[],
  progress: (message: string) => void,
) {
  const owner = account();
  let count = 0,
    failed = 0;
  for (const job of new Set(ids)) {
    if (owner !== account() || useSync.getState().offline)
      throw Error("Connection or account changed. Retry preparation.");
    progress("Checking files for #" + job + "…");
    try {
      const list = await files.list(job);
      for (const item of list) {
        try {
          if (owner !== account()) throw Error();
          await saveFile(job, item);
          count++;
        } catch {
          failed++;
        }
      }
    } catch {
      failed++;
    }
  }
  return { count, failed };
}
