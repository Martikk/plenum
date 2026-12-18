const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL,
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.setDefaultTimeout(7000);
  const go = (path) => p.goto("http://127.0.0.1:3127/" + path);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  try {
    await go("projects?id=2");
    await p.getByText("+ New work order", { exact: true }).click();
    assert.equal(await p.getByLabel("Link to project").inputValue(), "2");
    await p.locator("main textarea").first().fill("Demo pump test");
    await p.locator("input.font-mono").first().fill("PO-TEST");
    await btn("Create work order").click();
    await p.waitForURL(/work-orders\/view/);
    const id = new URL(p.url()).searchParams.get("id");
    await p.locator('main a[href="/projects?id=2"]').first().waitFor();
    await go("projects?id=2&view=Financials");
    await p.getByRole("region", { name: "Gross profit" }).waitFor();
    await p.locator('main aside a[href*="id=' + id + '"]').waitFor();
    await p
      .getByRole("region", { name: "Project operations" })
      .getByRole("button", { name: "Documents", exact: true })
      .click();
    await p.getByText("+ Add document").click();
    await p
      .getByLabel("New document")
      .setInputFiles({
        name: "test.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Valve details"),
      });
    await btn("Upload document").click();
    await btn("Preview").click();
    await p.getByText("Valve details").waitFor();
    await btn("Discuss revision 1").click();
    await p.getByText("+ New discussion").click();
    await p.getByLabel("Discussion subject").fill("Site revision review");
    await p.getByLabel("Message", { exact: true }).fill("Inspect this valve");
    await btn("Start discussion").click();
    await p.getByText("Inspect this valve").waitFor();
    await go("inbox");
    await p.getByText("Site revision review").click();
    await btn("Download referenced revision").waitFor();
    assert.deepEqual(errs, []);
    console.log(
      "Project creation link, profit, revision preview and inbox passed",
    );
  } catch (e) {
    console.error(
      p.url(),
      (await p.locator("main").innerText()).slice(-480),
      errs,
    );
    throw e;
  } finally {
    await browser.close();
  }
})();
