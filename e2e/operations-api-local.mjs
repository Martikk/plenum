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
const manager = await login("manager"),
  client = await login("customer"),
  dispatch = await login("dispatch");
const tech = await login("tech"),
  coord = await login("coordinator");
for (const token of [manager, client, dispatch, tech, coord]) assert.ok(token);
for (const token of [client, dispatch, tech, coord])
  assert.ok((await request("operations/Time", token)).error);
for (const token of [client, tech])
  assert.ok((await request("operations/Supply", token)).error);
for (const token of [dispatch, coord])
  assert.ok(Array.isArray(await request("operations/Supply", token)));
const version = (await request("operations/Supply", manager)).length;
const write = () =>
  request("operations/Supply", manager, {
    action: "Opening stock",
    fields: { Destination: "QA", SKU: "Test", Quantity: "2" },
    version,
  });
const race = await Promise.all([write(), write()]);
assert.equal(race.filter((x) => x.id === version + 1).length, 1);
assert.equal(race.filter((x) => x.error?.includes("Refresh")).length, 1);
const { buildings, equipment, workOrders } = await request(
  "bootstrap",
  manager,
);
const org = (e) => buildings.find((b) => b.id === e.buildingId)?.orgId;
const owned = equipment.find((e) => org(e) === 5),
  other = equipment.find((e) => org(e) && org(e) !== 5);
console.log("sites found", !!owned, !!other);
const post = async (user, area, action, fields) =>
  request("operations/" + area, user, {
    action,
    fields,
    version: (await request("operations/" + area, user)).length,
  });
assert.ok(owned && other, "Seed equipment in customer and other organizations");
const plan = {
  Equipment: String(owned.id),
  Year: "2030",
  Amount: "315",
  Condition: "Monitor",
  Proposal: "QA_Plan",
  Publish: "Yes",
};
assert.ok((await post(dispatch, "Assets", "Plan", plan)).error);
assert.ok((await post(manager, "Assets", "Plan", plan)).id);
await post(manager, "Assets", "Plan", {
  ...plan,
  Equipment: String(other.id),
  Proposal: "Other_QA",
});
const view = await request("portal", client);
assert.equal(view.plans.filter((p) => p.proposal === "QA_Plan").length, 1);
assert.ok(!view.plans.some((p) => p.proposal === "Other_QA"));
assert.ok(
  (await post(dispatch, "Assets", "Plan", { ...plan, Publish: "No" })).error,
);
await post(manager, "Assets", "Plan", { ...plan, Publish: "No" });
assert.ok(
  !(await request("portal", client)).plans.some(
    (p) => p.proposal === "QA_Plan",
  ),
);
const w = workOrders.find(
  (w) =>
    w.kind === "WO" &&
    w.time.some((t) => t.date && t.hours && t.personId !== 22),
);
assert.ok(w, "Seed a dated time entry for a non-manager first");
if (w) {
  const t = w.time.find((t) => t.date && t.hours && t.personId !== 22);
  const f = {
    WorkOrder: String(w.id),
    TimeID: String(t.id),
    Employee: String(t.personId),
    Hours: String(t.hours),
    Date: t.date,
    Type: t.type,
    Rate: "30",
  };
  assert.ok(
    (await post(manager, "Time", "Approve", { ...f, Hours: "99" })).error,
  );
  assert.ok((await post(manager, "Time", "Approve", f)).id);
  assert.ok((await post(manager, "Time", "Revoke", f)).id);
}
