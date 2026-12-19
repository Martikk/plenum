const { chromium } = require("playwright");
(async () => {
  const assert = require("node:assert/strict");
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 1400, height: 900 },
  });
  page.setDefaultTimeout(22000);
  await page.context().clearCookies();
  // Use a disposable local demo company only. QA stock and purchasing transactions are saved.
  const root = "http://127.0.0.1:3199";
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["http://127.0.0.1:3199", "http://127.0.0.1:4099"].includes(url.origin))
      return route.continue();
    return route.abort();
  });
  try {
    await page.goto(root + "/login");
    await page.locator("input[type=email]").first().fill("manager@plenum.demo");
    await page.locator("input[type=password]").first().fill("plenum-demo");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(
      (url) => url.pathname != "/login" && url.pathname != "/login/",
    );
    await page.goto(root + "/operations");
    await page.locator(".od-tab").first().waitFor();
    for (const button of await page.locator(".od-tab").all()) {
      const text = await button.textContent();
      const loaded = page
        .waitForResponse((r) => r.url().includes("/api/operations/"), {
          timeout: 7000,
        })
        .catch(() => null);
      await button.click();
      const result = ["Overview", "Takeoff", "Routes"].includes(text)
        ? null
        : await loaded;
      await page.waitForTimeout(180);
      if (!["Overview", "Routes", "Takeoff"].includes(text))
        assert.equal(result?.status(), 200, text);
      assert.equal(await page.locator(".od").count(), 1);
      assert.deepEqual(
        await page.locator(".od [role=alert]").allTextContents(),
        [],
      );
    }
    await page.getByRole("button", { name: "Inventory & POs" }).click();
    await page
      .getByRole("combobox", { name: "Action", exact: true })
      .selectOption({ label: "Opening stock" });
    await page.getByLabel("SKU", { exact: true }).fill("QA-" + Date.now());
    await page.getByLabel("Quantity", { exact: true }).fill("7");
    await page.getByLabel("To location", { exact: true }).fill("DEMO VAN");
    await page.getByRole("button", { name: "Save opening stock" }).click();
    await page.getByText("Opening stock recorded", { exact: false }).waitFor();
    console.log("Stock saved");
    const ref = "TEST-" + Date.now();
    async function submit(action, fields) {
      await page
        .getByRole("combobox", { name: "Action", exact: true })
        .selectOption({ label: action });
      for (const [label, value] of Object.entries(fields))
        await page.locator("input:not([type=checkbox]), textarea").and(page.getByLabel(label, { exact: true })).fill(value);
      await page
        .getByRole("button", {
          name: "Save " + action.toLowerCase(),
          exact: true,
        })
        .click();
      await page.getByText(action + " recorded ·", { exact: false }).waitFor();
    }
    await submit("Request", {
      "Request reference": ref,
      SKU: ref,
      Quantity: "2",
      "To location": "SHOP",
      Due: "2027-03-31",
      Owner: "QA",
    });
    await submit("Bid", {
      "Request reference": ref,
      Supplier: "QA Store",
      "Unit cost · CAD": "12",
      Expected: "2027-03-10",
    });
    const row = page
      .getByRole("row")
      .filter({ hasText: ref })
      .filter({ hasText: "QA Store" });
    await row.getByRole("button", { name: "Order", exact: true }).click();
    await page.getByLabel("Order reference", { exact: true }).fill(ref);
    await page.getByRole("button", { name: "Save order", exact: true }).click();
    await page.getByText("Order recorded ·").waitFor();
    await submit("Receive", { "Order reference": ref, Quantity: "2" });
    await submit("Match bill", {
      "Order reference": ref,
      Bill: ref,
      Quantity: "2",
      Subtotal: "24",
    });
    console.log("Request, bid, order, receipt and match saved");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Inventory & POs" }).click();
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 390);
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log(
      e.message.slice(0, 400),
      page.url(),
      (await page.locator("body").innerText()).slice(-380),
    );
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
