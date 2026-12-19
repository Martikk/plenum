// Only the directory handle is remembered. Browser permission is still required.
export type ArchiveFolder = FileSystemDirectoryHandle & {
  queryPermission(): Promise<PermissionState>;
  requestPermission(): Promise<PermissionState>;
};

export async function savedFolder(
  key: string,
  value?: FileSystemDirectoryHandle | null,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("allied-archive-folders", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("folders");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<ArchiveFolder | undefined>((resolve, reject) => {
      const tx = db.transaction(
        "folders",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("folders");
      const req =
        value === undefined
          ? store.get(key)
          : value === null
            ? store.delete(key)
            : store.put(value, key);
      tx.oncomplete = () =>
        resolve(value === undefined ? req.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
