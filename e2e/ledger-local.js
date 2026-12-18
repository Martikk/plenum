const assert = require("node:assert/strict");
const ts = require("typescript");
require.extensions[".ts"] = (m, path) =>
  m._compile(
    ts.transpileModule(require("node:fs").readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    path,
  );
const { columns, matchLedger } = require("../src/lib/reconcile.ts");
const invoice = {
  id: 22,
  lines: [{ amount: 100 }],
  date: "2026-01-01",
  status: "Sent",
};
const job = {
  id: 5,
  kind: "WO",
  materials: [
    {
      id: 7,
      status: "Office Received",
      unitCost: 50,
      qty: 2,
      vendor: "Acme",
      orderRef: "PO-1",
    },
  ],
};
const payment = "payment,tx-7,2026-01-02,22,105.00,CAD,,";
const bill = "bill,,2026-01-02,B22,100,CAD,Acme,PO-1";
const check = (...rows) =>
  matchLedger([columns.join(","), ...rows].join("\n"), [invoice], [job]);
assert.ok(check(payment, bill).every((x) => !x.reason));
assert.ok(check(payment, payment).every((x) => x.reason));
assert.ok(check(payment.replace("105", "106"))[0].reason);
assert.ok(check(bill.replace("Acme", "Other"))[0].reason);
assert.ok(check(bill.replace("CAD", "USD"))[0].reason);
job.materials[0].reconciledAt = "2026-01-03";
assert.ok(check(bill)[0].reason);
invoice.status = "Paid";
assert.ok(!check(payment)[0].reason);
assert.ok(check(payment.replace("105", "104"))[0].reason);
assert.ok(check(payment, payment).every(x => x.reason));
invoice.settlement = { reference: "TX-7" };
assert.ok(check(payment)[0].reason);
assert.ok(check(payment.replace("tx-7", "tx-other"))[0].reason);
const {fmtDate} = require("../src/lib/logic.ts");
assert.equal(fmtDate("2026-12-17"), fmtDate("2026-12-17T12:00:00"));
console.log("Ledger fixtures passed");
