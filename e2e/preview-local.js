const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(30000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const go = (path) => p.goto("http://127.0.0.1:3127/" + path);
    const button = (name) => p.getByRole("button", { name, exact: true });
    await go("projects");
    await button("Search").click();
    const search = p.getByLabel("Search everything");
    await search.fill("Cedarpoint");
    const row = p
      .locator("div.flex.items-center")
      .filter({ has: p.getByText("Project", { exact: true }) })
      .filter({ has: button("Preview") })
      .last();
    await row.getByText("Preview", { exact: true }).first().click();
    const panel = p.getByRole("dialog", { name: "Record preview" });
    await panel.getByLabel("Project name").fill("Preview test");
    await panel.getByText("Save changes").click();
    await p.getByText("Preview test", { exact: true }).first().waitFor();
    await button("Edit projects").click();
    await p.getByLabel("Filter original rows").fill("Preview test");
    await button("Copy 1 rows").waitFor();
    await p.getByLabel("Filter original rows").fill("");
    const sheet=p.getByRole("region",{name:"Edit projects"});
    await sheet.getByRole("button",{name:/^Name/}).click();
    const names=sheet.locator('input[aria-label$=" Name"]');
    assert.ok(await names.count()>=2);
    await names.first().evaluate(input=>{
      const data=new DataTransfer();
      data.setData("text/plain","First sorted project\nSecond sorted project");
      input.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
    });
    assert.equal(await names.nth(1).inputValue(),"Second sorted project");
    await names.nth(1).press("Control+d");
    assert.equal(await names.nth(1).inputValue(),"First sorted project");
    await go("work-orders/view?id=42997");
    await p.getByText("Historical estimate",{exact:true}).first().waitFor();
    await go("reconcile");
    await p.getByText("Read supplier invoice").click();
    await p
      .getByLabel("Invoice text")
      .fill(
        "Vendor: ABC\nInvoice # B-34\nPO: PO-9\nInvoice date: 2026-01-01\nSubtotal $1,300.00 CAD",
      );
    await button("Add to review").click();
    assert.match(await p.getByLabel("Statement rows").inputValue(), /B-34/);
    await go("dispatch");
    await button("Schedule…").first().click();
    await p.getByText("Suggested technicians").first().waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await go("my");
    await p.getByRole("navigation", { name: "Job shortcuts" }).waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    console.log(
      "Preview, project edits, filters, invoice draft, advice and mobile layout passed",
    );
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
