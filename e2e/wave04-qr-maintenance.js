const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, mobile, next) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept('Urgent HVAC'));
  await p.goto(B + (next ?? '/login')); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const fresh = async (p) => { await p.evaluate(() => localStorage.removeItem('plenum-demo-v1')); await p.reload(); await p.waitForTimeout(2500); };
(async () => {
  const b = await chromium.launch();
  // QR deep link → login → back to equipment
  let p = await signin(b, 'dispatch@plenum.demo', false, '/equipment?id=506');
  console.log('1 after login via QR link:', p.url(), '|', await p.locator('h1').innerText().catch(() => '?'));
  await p.goto(B + '/labels?building=101'); await p.waitForTimeout(2500);
  console.log('2 labels:', await p.locator('svg').count(), 'QR svgs'); await p.screenshot({ path: D + '/labels.png' });
  // maintenance: generate Nov PM (profile 704 has procedure + 705 invoice-only)
  await p.goto(B + '/maintenance'); await p.waitForTimeout(2500);
  // A fixed future November: the demo profiles are due then and nothing is generated yet, whatever month the test runs in.
  await p.getByLabel('Period').fill('2030-11'); await p.waitForTimeout(800);
  console.log('3 filters panel:', (await p.locator('section:has-text("Filters to order")').innerText()).split('\n').slice(0, 4).join(' | '));
  await p.click('button:has-text("Generate")'); await p.waitForTimeout(2500);
  const created = await p.getByText(/Created \d+ work order/).innerText(); console.log('4', created);
  console.log('5 report:', (await p.locator('section:has-text("Maintenance report")').locator('span').first().innerText()));
  await p.screenshot({ path: D + '/maint4.png', fullPage: true });
  const ids = [...created.matchAll(/#(\d+)/g)].map((m) => m[1]);
  // invoice-only WO: no time form + draft invoice
  for (const id of ids) {
    await p.goto(B + '/work-orders/view?id=' + id); await p.waitForTimeout(1500);
    const io = await p.getByText(/Invoice-only PM visit/).count(); const cl = await p.locator('text=/\\d+\\/\\d+$/').count();
    if (io) { await p.click('button:has-text("Invoices")'); await p.waitForTimeout(500); console.log(`6 #${id} invoice-only, invoices:`, await p.locator('tbody tr').count()); }
    if (cl) console.log(`7 #${id} has checklist`);
  }
  // saved view
  await p.goto(B + '/work-orders?f=Unassigned'); await p.waitForTimeout(2000);
  console.log('8 URL filter applied:', await p.locator('button:has-text("Unassigned")').first().getAttribute('class').then(c => c.includes('primary')));
  await p.click('button:has-text("Save view")'); await p.waitForTimeout(500); console.log('9 saved chip:', await p.getByText('Urgent HVAC').count());
  // tech: checklist + day done
  // Day Done is refused while Responding (GPP rule, wave43): finish the demo tech's Responding job first.
  const API = 'http://localhost:4000';
  const tok = (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'manager@plenum.demo', password: 'plenum-demo' }) })).json()).token;
  const hd = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
  for (const w of (await (await fetch(API + '/api/bootstrap', { headers: hd })).json()).workOrders.filter((x) => !x.closed && x.roles.some((r) => r.personId === 1 && r.status === 'Responding'))) {
    await fetch(API + '/api/work-orders/' + w.id, { method: 'PUT', headers: hd, body: JSON.stringify({ ...w, roles: w.roles.map((r) => (r.personId === 1 && r.status === 'Responding' ? { ...r, status: 'Complete' } : r)) }) });
  }
  p = await signin(b, 'tech@plenum.demo', true); await p.goto(B + '/my'); await p.waitForTimeout(2500);
  await p.locator('button:has-text("+1 h")').first().click().catch(() => {}); await p.waitForTimeout(800);
  await p.getByLabel("I'm off site and safe").check(); await p.click('button:has-text("Close my day")'); await p.waitForTimeout(2000);
  await fresh(p); console.log('10 day closed persisted:', await p.getByText(/Day closed at/).count());
  p = await signin(b, 'dispatch@plenum.demo'); console.log('11 dispatcher day status:', (await p.locator('section:has-text("Day done")').innerText()).split('\n').slice(0, 2).join(' | '));
  await b.close();
})();
