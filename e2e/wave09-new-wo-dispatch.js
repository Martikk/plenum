const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  const d = await signin(b, 'dispatch@plenum.demo');
  // from equipment → new WO
  await go(d, '/equipment?id=506'); await d.click('a:has-text("Work order for this unit")'); await d.waitForTimeout(2000);
  console.log('1 prefilled unit checked:', await d.locator('label:has(input:checked)').count(), '| past work panel:', await d.getByText('Recent work at this site').count(), '| open-dup warning:', await d.getByText(/still open here/).count());
  await d.fill('textarea', 'Unit tripping on high head pressure, tenant complaints.'); await d.getByLabel('Urgency').selectOption('High').catch(() => {});
  const poReq = await d.getByText('This contract requires a PO.').count();
  if (poReq) await d.fill('input.font-mono', 'HPM-12345');
  await d.click('button:has-text("Create work order")'); await d.waitForTimeout(2500);
  console.log('2 created:', d.url().replace(B, ''), '| PO required was', poReq, '| title:', (await d.locator('h1').innerText()).replace(/\s+/g, ' '));
  await go(d, '/dispatch'); console.log('3 new WO in backlog:', await d.locator('aside').getByText('Unit tripping on high head').count(), '| suggestion:', await d.locator('aside').getByText(/Suggest:/).first().innerText().catch(() => 'none'));
  await d.selectOption('select[aria-label="Colour blocks by"]', 'urgency'); await d.waitForTimeout(500);
  console.log('4 legend:', await d.locator('span:has-text("Medium")').count() > 0);
  await d.screenshot({ path: D + '/dispatch-urgency.png' });
  await d.click('button:has-text("week")'); await d.waitForTimeout(800); console.log('5 week load bars:', await d.locator('text=/\\d+ \\/ 40 h/').count());
  await d.screenshot({ path: D + '/dispatch-week.png' });
  // card warning
  await go(d, '/work-orders/new?building=101'); await d.getByLabel('Contract').selectOption({ index: 0 }).catch(() => {});
  const cs = await d.getByLabel('Contract').locator('option').allInnerTexts(); console.log('6 contracts on 101:', cs.join(' | '));
  for (let i = 0; i < cs.length; i++) { await d.getByLabel('Contract').selectOption({ index: i }); await d.waitForTimeout(300); const n = await d.getByText(/Card on file .* expires/).count(); if (n) { console.log('   card warning on', cs[i]); break; } }
  // reports
  const m = await signin(b, 'manager@plenum.demo'); await go(m, '/reports');
  const kc = m.locator('section:has-text("Compared with the previous")'); console.log('7 KPI tiles:', await kc.count() ? (await kc.innerText()).split('\n').slice(1, 7).join(' | ') : await m.getByText(/^No work in the previous/).innerText());
  console.log('8 hours structure:', (await m.locator('section:has-text("Hours structure")').innerText()).split('\n').slice(0, 4).join(' | '));
  console.log('9 tech perf rows:', await m.locator('section:has-text("Technician performance") tbody tr').count());
  await b.close();
})();
