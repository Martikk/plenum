import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  dropboxFolder,
  indexRegistry,
  forRecord,
  readOriginal,
  readStoredEntry,
} from "../src/lib/media-archive.ts";

const sha256 = createHash("sha256").update("abc").digest("hex");
const name = sha256.slice(0, 16) + "_example.pdf";
const row = {
  name: "example.pdf",
  historyId: "1",
  entityType: "Invoice",
  entityId: "7",
  status: "synced",
  archive: ["Allied-0001.zip", name],
  sha256,
  size: 3,
  type: "application/pdf",
};

test("source IDs are scoped by record type, missing files remain visible", () => {
  const index = indexRegistry(
    [
      row,
      {
        ...row,
        entityType: "Work Order",
        historyId: "2",
        status: "missing_path",
        archive: null,
      },
    ]
      .map((r) => JSON.stringify(r))
      .join("\n"),
  );
  assert.deepEqual(forRecord(index, "invoice", 7), [row]);
  assert.equal(forRecord(index, "wo", 7)[0].archive, null);
  assert.deepEqual(forRecord(index, "wo", 8), []);
  assert.throws(() =>
    indexRegistry(
      JSON.stringify({ ...row, archive: [row.archive[0], name + "/../file"] }),
    ),
  );
});

test("extracted file takes priority and corruption fails closed", async () => {
  const folder = (content) => ({
    getDirectoryHandle: async () => ({
      getFileHandle: async (key) => {
        assert.equal(key, name);
        return { getFile: async () => new Blob([content]) };
      },
    }),
  });
  assert.equal(await (await readOriginal(folder("abc"), row)).text(), "abc");
  await assert.rejects(readOriginal(folder("xyz"), row), /verification/);
});

test("missing folder loads only the matching stored ZIP entry", async () => {
  const zip = new Blob([
    execFileSync("python3", [
      "-c",
      `
import io,sys,zipfile
b=io.BytesIO()
with zipfile.ZipFile(b,"w") as z:
    z.writestr("other","xyz")
    z.writestr(sys.argv[1],"abc")
sys.stdout.buffer.write(b.getvalue())`,
      name,
    ]),
  ]);
  const root = {
    getDirectoryHandle: async () => {
      throw new DOMException("missing", "NotFoundError");
    },
    getFileHandle: async (key) => {
      assert.equal(key, row.archive[0]);
      return { getFile: async () => zip };
    },
  };
  assert.equal(await (await readOriginal(root, row)).text(), "abc");
  await assert.rejects(
    readStoredEntry(zip, { ...row, sha256: "0".repeat(64) }),
    /verification/,
  );
  await assert.rejects(readStoredEntry(zip.slice(1), row));
});

test("only Dropbox folder URLs accepted", () => {
  assert.ok(dropboxFolder("https://www.dropbox.com/scl/fo/example/key"));
  assert.equal(
    dropboxFolder("https://www.dropbox.com.example.org/scl/fo/example/key"),
    null,
  );
  assert.equal(dropboxFolder("javascript:alert(1)"), null);
});

test("work orders group exact source IDs and deduplicate repeated line IDs", async () => {
  const { archiveGroups } = await import("../src/lib/media-archive.ts");
  const index = indexRegistry(
    ["Work Order", "Invoice", "Time", "Part", "Equipment"]
      .map((entityType, i) =>
        JSON.stringify({ ...row, entityType, historyId: String(i + 1) }),
      )
      .join("\n"),
  );
  const related = { invoices: [7, 9], parts: [7, 7], times: [8] };
  assert.deepEqual(
    archiveGroups(index, "wo", 7, related).map(([label, rows]) => [
      label,
      rows.length,
    ]),
    [
      ["Work Order", 1],
      ["Invoice", 1],
      ["Part", 1],
    ],
  );
  assert.deepEqual(
    archiveGroups(index, "invoice", 7, related).map(([label]) => label),
    ["Invoice"],
  );
});
