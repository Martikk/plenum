// Run only against a disposable seeded Plenum database with a local API on port 4188.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const call = async (
  path,
  token,
  data,
  status = 200,
  method = data ? "POST" : "GET",
) => {
  const r = await fetch("http://127.0.0.1:4188/api/" + path, {
    redirect: "error",
    method,
    headers: {
      "Content-Type": "application/json",
      authorization: "Bearer " + token,
    },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  assert.equal(
    r.status,
    status,
    path + " " + r.status + " " + (result.error || ""),
  );
  return result;
};
const login = async (name) =>
  (
    await call("auth/login", "", {
      email: name + "@plenum.demo",
      password: process.env.DEMO_PASSWORD,
    })
  ).token;
const manager = await login("manager"),
  ceo = await login("ceo"),
  tech = await login("tech");
const data = await call("bootstrap", manager);
await call("operations/Finance", tech, undefined, 403);
const projects = data.projects.slice(0, 2).map((p) => p.id);
assert.equal(projects.length, 2);
const version = (await call("operations/Finance", manager)).length;
const Date = "2026-12-10",
  Notes = "Local QA",
  Reference = randomUUID();
const request = {
  action: "Split cost",
  fields: {
    Date,
    Notes,
    Reference,
    Project: String(projects[0]),
    Shares: projects[0] + ":30," + projects[1] + ":70",
    Amount: "123.45",
  },
  version,
};
const e = await call("operations/Finance", manager, request, 201);
assert.equal(e.pending, true);
await call("operations/Finance", manager, request, 409);
const approval = {
  action: "Approve change",
  fields: { RequestID: String(e.id), Date, Notes },
  version: e.id,
};
await call("operations/Finance", manager, approval, 403);
await call("operations/Finance", ceo, approval, 201);
await call("operations/Finance", ceo, { ...approval, version: e.id + 1 }, 400);
const job = data.workOrders.find((w) => w.kind === "WO" && !w.closed);
const path = "work-orders/" + job.id + "/files";
const payload = {
  name: "test.png",
  mime: "image/png",
  data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a2cAAAAASUVORK5CYII=",
  public: false,
  draft: {
    id: randomUUID(),
    email: "manager@plenum.demo",
    tenant: data.tenant.id,
  },
};
const file = await call(path, manager, payload, 201);
assert.equal(file.deviceUpload, payload.draft.id);
assert.equal((await call(path, manager, payload)).id, file.id);
await call(path, ceo, payload, 400);
await call(path, manager, { ...payload, name: "different.png" }, 409);
assert.ok(Array.isArray(await call("operations/Supply", manager)));
console.log(
  "PASS · independent approval, stale writes, role checks, photo retries and collisions",
);
