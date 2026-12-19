const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL,
  });
  const p = await browser.newPage({
    viewport: { width: 1666, height: 928 },
    colorScheme: "dark",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(4500);
  p.on("dialog", (d) => d.accept());
  const button = (name) => p.getByRole("button", { name, exact: true });
  const tab = (name) =>
    p
      .getByRole("region", { name: "Project operations" })
      .getByRole("button", { name, exact: true })
      .click();
  const go = (path) => p.goto("http://127.0.0.1:3127/" + path);
  try {
    await go("projects?id=2");
    await tab("Timeline");
    const bar = p.locator('[aria-label="Milestone chart"] button[aria-label^="Move "]:enabled').first();
    const before = await bar.getAttribute("title");
    const dates = before.match(/\d{4}-\d{2}-\d{2}/g);
    assert.equal(dates.length, 2);
    await bar.press("ArrowRight");
    const expected = before.replace(/\d{4}-\d{2}-\d{2}/g, day =>
      new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10));
    await p.waitForFunction(({ label, expected }) =>
      [...document.querySelectorAll('[aria-label="Milestone chart"] button')].some(b =>
        b.getAttribute("aria-label") === label && b.title === expected),
      { label: await bar.getAttribute("aria-label"), expected });
    await tab("Resources");
    await p.getByPlaceholder("New asset ID").fill("VAN-22");
    await button("Reserve").click();
    await button("Release").first().waitFor();
    await tab("Financials");
    await p.locator("[name=base]").fill("10000");
    await button("Save base value").click();
    await button("Edit cost plan").click();
    await button("Add row").click();
    const paste = async (value) =>
      p.getByLabel("1 Cost code", { exact: true }).evaluate((el, text) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData("text/plain", text);
        el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, value);
    await paste("Test\t8000\tbad\t700");
    await button("Apply 1 rows").click();
    await p.getByText(/Enter non-negative amounts/).waitFor();
    await paste("Test\t8000\t300\t700");
    await button("Apply 1 rows").click();
    await p.getByRole("cell", { name: "Test", exact: true }).waitFor();
    await p.locator("[name=amount]").fill("10001");
    await button("Create draft invoice").click();
    await p.getByText(/Check available balance/).waitFor();
    await p.locator("[name=amount]").fill("1000");
    await p.locator("[name=percent]").fill("10");
    await button("Create draft invoice").click();
    await p.getByText(/Draft #.*created for review/).waitFor();
    await p.getByLabel("Bill against").selectOption("release");
    await p.locator("[name=amount]").fill("100");
    await button("Create draft invoice").click();
    await p.locator('a[href*="/invoices?open="]').nth(1).waitFor();
    await tab("Documents");
    await p.getByText("+ Add document").click();
    const file = (name, body) =>
      p.getByLabel(name, { exact: true }).setInputFiles({
        name: "plan.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(body),
      });
    await file("New document", "first");
    await button("Upload document").click();
    await file("New revision", "second");
    await button("Upload revision").click();
    await p.getByText("Download revision 2").waitFor();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("Download revision 1").click(),
    ]);
    assert.equal(
      require("node:fs").readFileSync(await download.path(), "utf8"),
      "first",
    );
    await tab("Discussion");
    await p.getByText("+ New discussion").click();
    await p.getByLabel("Discussion subject").fill("Pump replacement");
    await p.getByLabel("Message", { exact: true }).fill("Check size");
    await button("Start discussion").click();
    await p.getByText("Check size").waitFor();
    await go("inbox");
    await p.getByText("Pump replacement").click();
    await p.getByLabel("Reply", { exact: true }).fill("Verified size");
    await button("Reply").click();
    await p.getByText("Verified size").waitFor();
    await go("projects?id=2");
    await tab("Discussion");
    await p.getByText("Pump replacement").click();
    await p.getByText("Verified size").waitFor();
    await tab("Handover");
    await button("Enable automatic handover").click();
    const status = p.getByLabel("Project status");
    for (const value of ["Done", "Active", "Done"])
      await status.selectOption({ label: value });
    await p.reload();
    await tab("Handover");
    assert.equal(
      await p
        .locator('a[href="/maintenance"]')
        .filter({ hasText: "Profile #" })
        .count(),
      2,
    );
    for (const width of [390, 1280, 1666]) {
      await p.setViewportSize({ width, height: 900 });
      for (const name of [
        "Schedule",
        "Resources",
        "Timeline",
        "Financials",
        "Handover",
        "Documents",
        "Discussion",
      ]) {
        await tab(name);
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " width " + width,
        );
      }
    }
    await go("");
    await p.getByText("Customize dashboard").click();
    await p.getByRole("checkbox", { name: "Projects", exact: true }).uncheck();
    await p.reload();
    await p.getByText("Customize dashboard").click();
    assert.equal(
      await p
        .getByRole("checkbox", { name: "Projects", exact: true })
        .isChecked(),
      false,
    );
    assert.deepEqual(errors, []);
    console.log("Office workflows passed");
  } catch (e) {
    console.error((await p.locator("main").innerText()).slice(-900), errors);
    throw e;
  } finally {
    await browser.close();
  }
})();
