const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto("http://127.0.0.1:3127/work-orders");
    const link = page.locator('main a[href*="/work-orders/view"]').first();
    const id = new URL(
      await link.getAttribute("href"),
      page.url(),
    ).searchParams.get("id");
    await page
      .getByRole("button", { name: "Preview work order " + id, exact: true })
      .click();
    const drawer = page.getByRole("dialog", { name: "Work order preview" });
    await drawer.getByText("Next", { exact: true }).click();
    await drawer.getByText("Previous", { exact: true }).click();
    assert((await drawer.innerText()).includes("#" + id));
    await page.keyboard.press("Escape");
    await link.click();
    await page.getByText("More actions", { exact: false }).click();
    await page.getByRole("button", { name: "Copy", exact: true }).waitFor();
    await page
      .getByRole("link", { name: "Create project", exact: true })
      .click();
    await page
      .getByText("Saving links this project", { exact: false })
      .waitFor();
    await page.locator("main input").first().fill("Demo installation");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const ops = page.getByRole("region", { name: "Project operations" });
    await ops.waitFor();
    assert(
      await page
        .locator("main")
        .innerText()
        .then((t) => t.includes("#" + id)),
    );
    await ops.getByText("Files", {exact:true}).click();
    await ops.getByText("Documents", {exact:true}).click();
    await ops.getByText(/Project notes and attachments require/).waitFor();
    await ops.getByText("Overview", {exact:true}).click();
    await ops.getByText("Activity", {exact:true}).click();
    const search = ops.getByLabel("Search project feed");
    await search.fill("no-such-event-xyz");
    await ops.getByText(/0 results/).waitFor();
    await search.fill("");
    await ops.getByText("Create task", {exact:true}).first().click();
    assert(await ops.getByLabel("Task description").inputValue());
    assert.equal(await ops.getByLabel("Task work order").inputValue(), id);
    await ops.getByText("Register", { exact: true }).click();
    await ops.getByLabel("Register description").fill("Add second pump");
    await ops.getByLabel("Amount ($)").fill("135.25");
    await ops.getByText("Add entry").click();
    await ops.getByLabel("Entry 1 state").selectOption("Accepted");
    await ops.getByText(/Accepted · .*135.25/).waitFor();
    for (const title of ["Order parts", "Install"]) {
      await page.getByLabel("New milestone").fill(title);
      await page.getByRole("button", { name: "Add", exact: true }).click();
    }
    await ops.getByText("Timeline", { exact: true }).click();
    await ops.getByLabel("After").last().selectOption({ label: "Order parts" });
    await ops.getByText("Waiting for Order parts").waitFor();
    assert.equal(
      await ops.getByLabel("After").first().locator("option").count(),
      1,
    );
    await ops.getByText("Tasks", { exact: true }).click();
    await ops.getByLabel("Task description").fill("Check lead time");
    await ops.getByLabel("Task owner").selectOption({ index: 1 });
    await ops.getByText("Add task").click();
    await ops.getByText("Check lead time").waitFor();
    const dispatch = await ops
      .getByText("Open dispatch", { exact: false })
      .getAttribute("href");
    await ops.getByText("Purchasing", {exact:true}).click();
    await ops.getByText("Procurement").click();
    await ops.getByText("Open project purchases", { exact: false }).click();
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Project filter"]')?.value,
    );
    await page.goto(new URL(dispatch, page.url()).href);
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Backlog project"]')?.value,
    );
    assert.deepEqual(errors, []);
    console.log("Work order → project → task → purchasing → dispatch passed");
  } catch (e) {
    console.log(
      page.url(),
      (
        await page
          .locator("main")
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(0, 300),
      errors,
    );
    throw e;
  } finally {
    await browser.close();
  }
})();
