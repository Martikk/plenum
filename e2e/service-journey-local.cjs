// Isolated demo stack only. Block external traffic, including mail and charging.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const root = "http://localhost:3000",
  errors = [];
const button = (p, name) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const go = async (p, path) => {
  await p.goto(root + path);
  await p.locator("main").waitFor();
};
const fits = async (p) =>
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    p.url() + " overflows",
  );
let page;
(async () => {
  const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
  async function login(role, width = 1370) {
    const p = (page = await b.newPage({
      serviceWorkers: "block",
      viewport: { width, height: 900 },
    }));
    await p.route("**/*", (r) =>
      [root, "http://localhost:4000"].includes(
        new URL(r.request().url()).origin,
      ) && !/(send-email|payment|\/mail\/send)/.test(r.request().url())
        ? r.continue()
        : r.abort(),
    );
    p.setDefaultTimeout(4300);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400 && r.request().method() !== "GET")
        console.log(role, r.status(), r.url().split("?")[0]);
    });
    await p.goto(root + "/login");
    await p.fill("input[type=email]", role + "@plenum.demo");
    await p.fill("input[type=password]", "plenum-demo");
    await button(p, "Sign in").click();
    await p.waitForURL((u) => !u.pathname.includes("login"));
    console.log("Signed in", role);
    return p;
  }
  try {
    const d = await login("dispatch");
    await go(d, "/work-orders/new");
    const pick = async (p) => {
      let f = p.getByLabel("Find building");
      await f.fill("4700 Richmond");
      await p.getByRole("option", { name: /Fraser Commons/ }).waitFor();
      await f.press("ArrowDown");
      await f.press("Enter");
      await p.getByText("Fraser Commons", { exact: true }).first().waitFor();
    };
    await pick(d);
    await d
      .getByPlaceholder("As the caller described it")
      .fill("Test service journey");
    await d.getByLabel(/Assign & schedule now/).check();
    await d.getByRole("combobox", { name: /Technician/ }).selectOption("1");
    await d
      .locator("input[type=datetime-local]")
      .fill(
        new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 11) + "11:00",
      );
    let confirm = d.getByLabel("Book despite these conflicts");
    if (await confirm.count()) await confirm.check();
    await button(d, "Create & schedule").click();
    await d.waitForURL(/work-orders\/view/);
    const directId = new URL(d.url()).searchParams.get("id");
    console.log("Booked", directId);
    await d.getByText("Test service journey").first().waitFor();
    const u = await login("customer", 390);
    await go(u, "/portal");
    await button(u, /Service requests/).click();
    await button(u, "Request service").click();
    await u.getByLabel("Your name").fill("Local QA");
    await u.getByPlaceholder(/No heat/).fill("Test portal intake");
    await fits(u);
    await button(u, "Send request").click();
    await u
      .getByText(/Test portal intake|Request #.*received/)
      .first()
      .waitFor();
    const receipt = await u
      .getByText(/Request #.*received/)
      .first()
      .innerText();
    const req = receipt.match(/#(\d+)/)[1];
    console.log("Customer sees request", req);
    page = d;
    await go(d, "/");
    await button(d, /^Notifications/)
      .first()
      .click();
    await d
      .getByText(new RegExp("New portal request #" + req))
      .first()
      .click();
    await d.getByText("Portal request · Local QA").waitFor();
    await d.getByText("Test portal intake").first().waitFor();
    console.log("Dispatch sees portal request", req);
    await d.getByRole("link", { name: "Schedule visit" }).click();
    const form = d.getByRole("form", {
      name: "Schedule #" + req + " Primary Tech",
    });
    await form.waitFor();
    assert.equal(await d.getByLabel("Search backlog").inputValue(), "#" + req);
    await form.getByRole("combobox", { name: /Technician/ }).selectOption("1");
    d.on("dialog", (dialog) =>
      dialog.type() === "confirm" &&
      /already booked|Stat holiday/.test(dialog.message())
        ? dialog.accept()
        : dialog.dismiss(),
    );
    await button(form, "Schedule").click();
    await form.waitFor({ state: "hidden" });
    const id = req;
    console.log("Scheduled portal job", id);
    const t = await login("tech", 390);
    await go(t, "/my");
    await button(t, /^Notifications/)
      .first()
      .click();
    await t
      .getByText(new RegExp("booked: #" + id))
      .first()
      .click();
    const job = t.locator('.card[id^="visit-' + id + '-"]');
    await t.waitForURL(/visit=/);
    await job.waitFor();
    await fits(t);
    await job.getByLabel("Add 1 hour to #" + id).click();
    await job.getByLabel("Part or material").fill("Test elbow");
    await button(job, "Add material").click();
    await job
      .getByText(/Test elbow/)
      .first()
      .waitFor();
    await job
      .locator("textarea")
      .first()
      .fill("Checked pressure and replaced elbow");
    const image = await job.getByLabel("Part or material").screenshot();
    await job
      .locator("input[type=file][multiple]")
      .setInputFiles({
        name: "qa-proof.png",
        mimeType: "image/png",
        buffer: image,
      });
    await job.locator("figure [title*=qa-proof]").waitFor();
    await button(job, "Get signature").click();
    const pad = job.locator("canvas");
    await pad.scrollIntoViewIfNeeded();
    const box = await pad.boundingBox();
    await t.mouse.move(box.x + 20, box.y + 20);
    await t.mouse.down();
    await t.mouse.move(box.x + 90, box.y + 50, { steps: 6 });
    await t.mouse.up();
    await job.getByLabel("Name of person signing").fill("DEMO QA");
    await button(job, "Save signature").click();
    await job.getByRole("img", { name: "Signature of DEMO QA" }).waitFor();
    await button(job, "Complete").click();
    await job.getByText("Your assignment is complete.").waitFor();
    console.log("Visit completed with photo, signature, time and materials");
    const m = await login("manager");
    await go(m, "/work-orders/view?id=" + id);
    await m
      .getByText(/Checked pressure and replaced elbow/)
      .first()
      .waitFor();
    console.log("Manager sees work performed");
    await button(m, "Create invoice").first().click();
    await m.waitForURL(/invoices.*open/);
    const draft = new URL(m.url()).searchParams.get("open");
    await button(m, "Submit for review").click();
    await button(m, "Submit for review").waitFor({ state: "hidden" });
    console.log("Submitted invoice from completed visit", draft);
    await go(m, "/quotes/new");
    await m.getByLabel("Find building").waitFor();
    assert(await button(m, "Save draft").isDisabled());
    await m.getByLabel("Find building").focus();
    await m.getByLabel("Find building").press("Enter");
    assert.equal(await m.getByLabel("Find building").count(), 1);
    await pick(m);
    await button(m, "Change").first().click();
    await m.getByLabel("Find building").waitFor();
    assert(await m.getByLabel("Contract", { exact: true }).isDisabled());
    await pick(m);
    await m
      .getByPlaceholder("What the customer reported")
      .fill("Test office quote");
    await button(m, "Save draft").click();
    await m.waitForURL(/work-orders\/view/);
    console.log("Manager saved draft", m.url());
    await go(t, "/quotes/new");
    page = t;
    await pick(t);
    await fits(t);
    await t
      .getByPlaceholder("What the customer reported")
      .fill("Test pricing transfer");
    await t.getByLabel("Line 1 item").fill("Part without price");
    await t.getByLabel("Service Coordinator for pricing").selectOption("20");
    await button(t, /Request pricing/).click();
    await t.waitForURL(/work-orders\/view/);
    const quote = new URL(t.url()).searchParams.get("id");
    const c = await login("coordinator");
    await go(c, "/");
    await button(c, /^Notifications/)
      .first()
      .click();
    await c
      .getByText(new RegExp("Pricing requested for quote #" + quote))
      .first()
      .click();
    await c
      .getByText(/Test pricing transfer/)
      .first()
      .waitFor();
    console.log("Coordinator sees quote", quote);
    await go(c, "/invoices?open=" + draft);
    await c.getByText("An invoice approver must approve and send.").waitFor();
    assert.equal(await button(c, /^Approve only/).count(), 0);
    page = m;
    await go(m, "/invoices?open=" + draft);
    await button(m, /^Approve only/).waitFor();
    console.log("Invoice approval available");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-1050), errors);
    throw e;
  } finally {
    await b.close();
  }
})();
