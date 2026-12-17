const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const D = process.argv[2];
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PE', e.message)); p.on('dialog', d => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1500);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo');
  await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
const go = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); };
(async () => {
  const b = await chromium.launch();
  const m = await signin(b, 'manager@plenum.demo');
  // company settings → print
  await go(m, '/settings'); const sec = m.locator('section:has-text("Company & documents")');
  await sec.locator('label:has-text("Company name") input, div:has(> div:text-is("Company name")) input').first().fill('Northline Mechanical Ltd.').catch(async () => {});
  const inputs = sec.locator('input'); await inputs.nth(0).fill('Northline Mechanical Ltd.'); await inputs.nth(5).fill('Net 15. Interest 2% per month on overdue balances.');
  await sec.locator('button:has-text("Save")').click(); await m.waitForTimeout(1500);
  await go(m, '/print?doc=invoice&id=31002'); const txt = await m.locator('body').innerText();
  console.log('1 letterhead:', txt.includes('Northline Mechanical Ltd.'), '| terms:', txt.includes('Net 15.'));
  // business unit on contract + search filter
  await go(m, '/contracts'); console.log('2 units in list:', await m.getByText('· Plumbing').count());
  await go(m, '/search?unit=Plumbing'); console.log('3 search by unit:', await m.locator('span:has-text("result")').first().innerText());
  // GL CSV
  await go(m, '/invoices'); const [dl] = await Promise.all([m.waitForEvent('download'), m.click('button:has-text("Lines with GL codes")')]);
  const fs = require('fs'); const csv = fs.readFileSync(await dl.path(), 'utf8'); console.log('4 GL csv:', csv.split('\n').slice(0, 2).join(' || '));
  // versions: edit WO then view
  await go(m, '/work-orders/view?id=42978'); await m.locator('textarea').nth(1).fill('Replaced 2 thermostats, programmed per tenant schedule. Verified operation.'); await m.locator('textarea').nth(1).blur(); await m.waitForTimeout(2500);
  await m.click('button:has-text("History")'); await m.click('button:has-text("Saved versions")'); await m.waitForTimeout(1500);
  console.log('5 versions:', (await m.locator('li:has-text("Changed after this")').first().innerText().catch(() => 'none')).replace(/\s+/g, ' ').slice(0, 160));
  // equipment pick-lists
  await go(m, '/equipment'); await m.click('button:has-text("Add unit")'); console.log('6 type options:', await m.locator('#eq-types option').count(), '| mfr options:', await m.locator('#eq-mfr option').count());
  // payroll modes
  await go(m, '/reports'); await m.click('button:has-text("This month")'); console.log('7 month rows:', await m.locator('section:has-text("Hours by employee") tbody tr').count());
  // bulk handoff: Marco (id 3?) find a tech with open roles
  const d = await signin(b, 'dispatch@plenum.demo');
  const pid = await d.evaluate(() => { const s = (dispatchEvent(new Event('pagehide')), JSON.parse(localStorage.getItem('plenum-demo-v1'))).state; const c = {}; for (const w of s.workOrders) if (!w.closed) for (const r of w.roles) if (r.personId && r.personId < 20 && !['Complete', 'Declined'].includes(r.status)) c[r.personId] = (c[r.personId] || 0) + 1; return Number(Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]); });
  await go(d, '/people?id=' + pid); const btn = d.locator('section:has-text("Hand off open work") button:has-text("Move")');
  const label = await btn.innerText(); await d.locator('section:has-text("Hand off open work") select').selectOption({ index: 1 });
  await d.locator('section:has-text("Hand off open work") input').nth(1).fill('sick'); await btn.click(); await d.waitForTimeout(2500);
  console.log('8 bulk handoff:', label, '→', await d.getByText(/Moved \d+ assignment/).innerText().catch(() => 'no'));
  // tech pool (mobile)
  const t = await signin(b, 'tech@plenum.demo', true); await go(t, '/my');
  const pool = await t.getByText(/Open jobs you can take/).innerText().catch(() => 'none'); console.log('9 pool:', pool);
  if (pool !== 'none') { await t.locator('button:has-text("Take it")').first().click(); await t.waitForTimeout(2500); await t.reload(); await t.waitForTimeout(2500); console.log('10 after take:', await t.getByText(/Open jobs you can take/).count(), 'pool headers left'); }
  await t.screenshot({ path: D + '/my.png', fullPage: true });
  await b.close();
})();
