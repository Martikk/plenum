const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL,
  });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.goto("http://127.0.0.1:3127/dispatch");
    const board = page.locator("[data-timeline]");
    const slider = page.getByRole("slider", {
      name: "Scroll schedule horizontally",
    });
    await board.waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: "Hide backlog" }).click();
    await page.getByRole("button", { name: "Show backlog" }).click();
    for (const width of [1666, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForFunction(() => {
        const b = document.querySelector("[data-timeline]");
        return (
          Number(document.querySelector("input[type=range]").max) ===
          b.scrollWidth - b.clientWidth
        );
      });
      await slider.press("End");
      await page.waitForFunction(
        () => {
          const b = document.querySelector("[data-timeline]");
          return b.scrollLeft + b.clientWidth >= b.scrollWidth - 1;
        },
        null,
        { timeout: 2000 },
      );
      const box = await slider.boundingBox();
      console.log(width, box);
      assert(box.y + box.height <= 800);
      await slider.press("Home");
      assert.equal(await board.evaluate((b) => b.scrollLeft), 0);
    }
    await page.getByLabel("Timeline zoom").selectOption("2760");
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: /^week$/i }).click();
    await slider.press("End");
    assert((await slider.boundingBox()).y < 720);
    assert(await board.evaluate((b) => b.scrollLeft > 0));
    await page.goto("http://127.0.0.1:3127/features");
    await page.getByText("Contact sales for a quote").click();
    const form = page.locator("form[name=plenum-sales]");
    assert.equal(await form.evaluate((f) => f.checkValidity()), false);
    await form.getByLabel("Work email").fill("test@example.com");
    await form.getByLabel("Company").fill("Fictional HVAC");
    assert.equal(await form.evaluate((f) => f.checkValidity()), true);
  } finally {
    await browser.close();
  }
})();
