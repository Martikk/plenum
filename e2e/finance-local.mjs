// Writes to a disposable seeded local database only. Run against the demo tenant.
async function request(path, token, data) {
  const x = await fetch("http://127.0.0.1:4099/api/" + path, {
    redirect: "error",
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const r = await x.json();
  console.log(path, x.status, r.error || "");
  return r;
}
import assert from "node:assert/strict";
async function login(user) {
  return (
    await request("auth/login", null, {
      email: user + "@plenum.demo",
      password: "plenum-demo",
    })
  ).token;
}
const ceo = await login("ceo");
const manager = await login("manager"),
  tech = await login("tech");
assert.ok(manager && tech);
assert((await request("operations/Finance", tech)).error);
const { workOrders, projects, contracts } = await request("bootstrap", manager);
const c = contracts.find(
  (c) =>
    c.active &&
    workOrders.some(
      (w) => w.kind === "WO" && c.buildingIds.includes(w.buildingId),
    ),
);
const w = workOrders.find(
  (w) => w.kind === "WO" && c.buildingIds.includes(w.buildingId),
);
const id = Math.max(10, ...projects.map((x) => x.id)) + 1;
const p = {
  id,
  name: "QA turnover",
  woIds: [w.id],
  orgId: c.orgId,
  wiki: "",
  milestones: [],
  status: "Done",
  handover: {
    contract: c.id,
    month: 4,
    interval: 6,
    hours: 1,
    tech: 0,
    sites: [w.buildingId],
  },
};
const put = async (obj) => {
  const res = await fetch(
    "http://127.0.0.1:4099/api/simple/projects/" + obj.id,
    {
      method: "PUT",
      headers: {
        authorization: "Bearer " + manager,
        "content-type": "application/json",
      },
      body: JSON.stringify(obj),
    },
  );
  return res.json();
};
const first = await put(p);
assert.equal(first.profiles?.length, 1, first.error);
assert.equal((await put(p)).profiles[0].id, first.profiles[0].id);
assert.ok(
  (
    await put({
      ...p,
      id: id + 1,
      handover: { ...p.handover, sites: [w.buildingId, 9999999] },
    })
  ).error,
);
const refreshed = await request("bootstrap", manager);
assert(!refreshed.projects.some((o) => o.id === id + 1));
assert(
  !refreshed.profiles.some((o) => o.handoverKey?.startsWith(id + 1 + "-")),
);
const version = (await request("operations/Finance", manager)).length;
const move = {
  action: "Move cost",
  version,
  fields: {
    Project: String(id),
    Target: String(projects[0].id),
    Date: "2026-02-11",
    Amount: "25.12",
    Notes: "test",
    Reference: "move-" + id,
  },
};
const post = () => request("operations/Finance", manager, move);
assert.equal(
  (await Promise.all([post(), post()])).filter((x) => x.id).length,
  1,
);
const decide = (v) =>
  request("operations/Finance", ceo, {
    action: "Approve change",
    version: v,
    fields: { RequestID: String(v), Date: "2026-02-11", Notes: "Reviewed" },
  });
assert.equal((await decide(version + 1)).id, version + 2);
assert.equal(
  (
    await request("operations/Finance", manager, {
      version: version + 2,
      action: "Reverse",
      fields: {
        EntryID: String(version + 1),
        Date: "2026-02-11",
        Notes: "undo",
      },
    })
  ).id,
  version + 3,
);
assert.equal((await decide(version + 3)).id, version + 4);
const batch = await request("archive?ids=" + w.id, manager);
assert.deepEqual(
  batch.workOrders.map((job) => job.id),
  [w.id],
);
assert.ok((await request("archive?ids=0,1", manager)).error);
const time = await request("operations/Time", manager);
const locked = await request("operations/Time", manager, {
  version: time.length,
  action: "Close through",
  fields: { Date: "2026-12-31", Notes: "QA pending lines" },
});
assert.match(locked.error, /unapproved time entries/);
const dates = "payroll/jobs?from=2026-01-01&to=2026-12-31";
assert.ok((await request(dates, tech)).error);
assert.ok((await request(dates, manager)).length);
