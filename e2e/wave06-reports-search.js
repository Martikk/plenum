const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'manager@plenum.demo');
  // settings: note templates + validity
  await go(m, '/settings');
  await m.fill('textarea', 'Left voicemail for site contact\nParts ordered, ETA to follow'); await m.getByRole('textbox', { name: /Quote valid for/ }).fill('14');
  await m.locator('section:has-text("Notes & quotes") button:has-text("Save")').click(); await m.waitForTimeout(1500);
  // rate log
  await go(m, '/contracts/view?id=1006'); await m.click('button:has-text("Apply to")'); await m.waitForTimeout(1500);
  await go(m, '/contracts/view?id=1001'); console.log('1 rate log:', (await m.locator('div.card:has-text("Rate changes") tbody tr').first().innerText()).replace(/\s+/g, ' '));
  // reports
  await go(m, '/reports'); console.log('2 by contract rows:', await m.locator('section:has-text("By contract") tbody tr').count(), '| payroll rows:', await m.locator('section:has-text("Payroll hours") tbody tr').count());
  // material search
  await go(m, '/pricebook'); await m.fill('input[placeholder*="across all work orders"]', 'thermostat'); await m.waitForTimeout(500);
  console.log('3 material search:', await m.locator('section:has-text("Materials used") tbody tr').count());
  // invoice detail
  await go(m, '/print?doc=invoice&id=31002&detail=1'); console.log('4 invoice detail:', await m.getByText('Detail · labour').count(), await m.locator('table').count(), 'tables');
  await m.screenshot({ path: D + '/inv-detail.png', fullPage: true });
  // advanced search via URL
  await go(m, '/search?kind=WO&org=5'); console.log('5 search:', await m.locator('span:has-text("result")').first().innerText());
  // coordinator: watch, note template, pending work, quick date, quote validity
  const c = await signin(b, 'coordinator@plenum.demo');
  await go(c, '/equipment?id=506'); await c.fill('input[placeholder*="next PM"]', 'Replace belt A42 at next PM'); await c.click('section:has-text("Next visit") button:has-text("Add")'); await c.waitForTimeout(1500);
  const eqWo = await c.evaluate(() => { const s = (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem('plenum-demo-v1'))).state; return s.workOrders.find((w) => w.equipmentIds.includes(506) && w.kind === 'WO')?.id; });
  await go(c, '/work-orders/view?id=' + eqWo); console.log('6 pending on WO', eqWo, ':', await c.getByText('Replace belt A42 at next PM').count());
  await c.click('button:has-text("Watch")'); await c.waitForTimeout(1200);
  await c.click('button:has-text("History")'); await c.click('button:has-text("Parts ordered")'); console.log('7 template filled:', await c.locator('input[placeholder*="ote"]').inputValue());
  await go(c, '/work-orders/view?id=42994'); await c.click('button:has-text("Send to customer"), button:has-text("Date Sent")').catch(() => {});
  console.log('8 quote valid until:', await c.locator('label:has-text("Valid until") input, label:has-text("Expired") input').inputValue().catch(() => 'n/a'));
  await go(c, '/'); await c.fill('input[aria-label="Due date"]', 'fri'); await c.waitForTimeout(300);
  console.log('9 quick date:', await c.locator('input[aria-label="Due date"] + span').innerText().catch(() => 'none'));
  // dispatcher writes on watched WO → coordinator notification
  const d = await signin(b, 'dispatch@plenum.demo'); await go(d, '/work-orders/view?id=' + eqWo); await d.click('button:has-text("History")');
  await d.fill('input[placeholder*="ote"]', 'Tenant asked for morning visit'); await d.click('div:has(> select[aria-label="Note flag"]) > button'); await d.waitForTimeout(1500);
  await go(c, '/'); await c.waitForTimeout(31000); await c.reload(); await c.waitForTimeout(2500);
  await c.locator('header button:has(svg.lucide-bell)').first().click().catch(() => {}); await c.waitForTimeout(600);
  console.log('10 watch notification:', await c.getByText(/Watching #\d+: Tenant asked/).count());
  // portal: expired quote
  await b.close();
})();
