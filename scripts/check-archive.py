"""Compare a migration JSONL with extracted archives, without fetching cloud placeholders."""
import argparse, csv, hashlib, json, zipfile
from collections import Counter
from pathlib import Path

def audit(row, folder, fallback, seen):
    if not row.get("path") or not row.get("archive"):
        return "source path missing"
    archive, name = row["archive"]
    if any(Path(v).name != v or v in (".", "..") for v in (archive, name)):
        return "invalid path"
    target = folder / Path(archive).stem / name
    fingerprint = (archive, name, row.get("size"), row.get("sha256"))
    if fingerprint in seen:
        return seen[fingerprint]
    if target.is_symlink() or target.parent.is_symlink():
        return "symlink skipped"
    if target.is_file():
        meta = target.stat()
        if meta.st_size != row["size"]:
            return "size mismatch"
        if getattr(meta, "st_flags", 0) & 0x40000000 or (meta.st_size and not meta.st_blocks):
            seen[fingerprint] = "cloud size only"
            return seen[fingerprint]
        with target.open("rb") as f:
            digest = hashlib.file_digest(f, "sha256").hexdigest()
        result = "hash verified"
    elif (fallback / archive).is_file():
        with zipfile.ZipFile(fallback / archive) as z, z.open(name) as f:
            digest = hashlib.file_digest(f, "sha256").hexdigest()
        result = "local ZIP only"
    else:
        return "not located"
    seen[fingerprint] = result if digest == row["sha256"] else "hash mismatch"
    return seen[fingerprint]

if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("registry",type=Path)
    args.add_argument("folder",type=Path)
    args.add_argument("output",type=Path)
    a = args.parse_args()
    counts, seen, ids = Counter(), {}, set()
    with a.registry.open() as records, a.output.open("x", newline="", encoding="utf-8-sig") as out:
        writer = csv.writer(out)
        writer.writerow(["History ID","Record type","Source ID","Result"])
        for line in records:
            row=json.loads(line)
            try:
                state=audit(row,a.folder,a.registry.parent,seen)
            except (KeyError, OSError, ValueError, zipfile.BadZipFile) as e:
                state=type(e).__name__
            if row["historyId"] in ids:
                state="duplicate history ID"
            ids.add(row["historyId"])
            counts[state]+=1
            writer.writerow([int(row["historyId"]),row["entityType"],int(row["entityId"]),state])
    print(len(ids),"distinct IDs",len(seen),"checked archive entries",counts)
