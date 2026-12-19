// Signed-in local demo stack only. Follow dashboard cards without changing any records.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const root = "http://localhost:3000";
const queues = [
  ["Purchasing", "Late deliveries", "On order"],
  ["Accounting", "Supplier bills to check", "Needs supplier invoice"],
  ["Estimator", "Draft quotes", "Draft"],
  ["Estimator", "Pricing", "Pricing"],
  ["Estimator", "Awaiting client", "Sent"],
  ["Accounting", "Sent invoices", "Sent"],
  ["Owner", "Invoices in review", "Review Reqd"],
];
(async () => {
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
  try {
    const p = await browser.newPage({ serviceWorkers: "block" });
    await p.route("**/*", r =>
      [root, "http://localhost:4000"].includes(new URL(r.request().url()).origin)
        ? r.continue() : r.abort());
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    p.setDefaultTimeout(20000);
    await p.goto(root + "/login");
    await p.fill("input[type=email]", "ceo@plenum.demo");
    await p.fill("input[type=password]", process.env.DEMO_PASSWORD || "plenum-demo");
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    const select = p.getByLabel("Dashboard view", { exact: true });
    await select.waitFor();
    for (const [view, label, expected] of queues) {
      await p.goto(root);
      await select.selectOption({ label: view });
      await select.locator("xpath=ancestor::section[1]").getByRole("link").filter({ hasText: label }).click();
      if (view === "Purchasing" || label.includes("Supplier")) {
        await p.getByRole("tab", { name: new RegExp("^" + expected), selected: true }).waitFor();
        if (expected === "On order") assert(await p.getByLabel("Late deliveries on open jobs only").isChecked());
      } else {
        const chip = view === "Estimator"
          ? ({ Pricing: "Needs pricing", Sent: "Awaiting customer" }[expected] || expected)
          : expected;
        await p.getByRole("button", { name: new RegExp("^" + chip), pressed: true }).first().waitFor();
        await p.getByRole("button", { name: "Detailed", exact: true }).click();
        const status = p.locator('[id="cs-Status"]');
        await status.waitFor({state:"attached"});
        assert.equal(await status.inputValue(), expected);
        await p.getByRole("button", { name: "Modern", exact: true }).click();
      }
      console.log(view, label, expected, "OK");
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
