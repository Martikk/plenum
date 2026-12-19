const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(18000);
    const go = async (path) => {
      await p.goto("http://127.0.0.1:3127/" + path);
      await p.locator("main").waitFor();
    };
    await go("reconcile");
    await p
      .getByLabel("Statement rows")
      .fill(
        "type,reference,date,number,amount,currency,vendor,order\npayment,ABC,2026-01-01,999999,12,CAD,,",
      );
    await p.getByText("No unmatched sent or paid invoice").waitFor();
    await go("inbox");
    await p.getByText("Email · shared mailbox").click();
    await p.getByPlaceholder("Recipient email").fill("demo@example.com");
    await go("projects");
    await p.getByRole("button", { name: "Detailed", exact: true }).click();
    for (const path of [
      "projects",
      "projects?id=2",
      "work-orders",
      "work-orders/view?id=43018",
      "invoices",
      "buildings",
      "contracts",
      "dispatch",
      "equipment",
      "issues",
      "maintenance",
      "orgs",
      "people",
      "pricebook",
      "procedures",
      "quotes",
      "search",
      "",
    ]) {
      await go(path);
      await p
        .getByRole("button", { name: "Detailed", exact: true })
        .first()
        .waitFor();
      await p.waitForTimeout(250);
      for (const width of [1440, 390]) {
        await p.setViewportSize({ width, height: 900 });
        await p.waitForTimeout(100);
        const overflow = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (overflow > 0) console.log(path, width, overflow);
        if (width === 1440 && path === "projects")
          await p.screenshot({ path: "/tmp/detailed.png" });
      }
    }
    assert.deepEqual(errors, []);
    console.log("Checked statement import, inbox and detailed pages");
  } finally {
    await b.close();
  }
})();
