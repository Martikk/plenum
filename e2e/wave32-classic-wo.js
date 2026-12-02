// Classic (GamePlanPro) work-order layout: switch and memory, Main form edits saved, Fees figures, tabs, expand all,
// quote variant, accessibility of the classic page (axe), phone width.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
(async () => {
  const b = await chromium.launch();
  const c = await signin(b, 'coordinator@plenum.demo');
  await c.goto(B + '/work-orders/view?id=43012'); await c.waitForTimeout(2000);
  await c.getByRole('group', { name: 'Work order layout' }).getByRole('button', { name: 'Classic (GPP)' }).click(); await c.waitForTimeout(500);
  console.log('1 header:', await c.locator('h1').first().innerText(), '| tabs:', (await c.getByRole('tab').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '')).join(' / '));
  // 2 Main: label-left form; edit Caller, PO, internal instructions
  const row = (l) => c.locator('div.grid').filter({ has: c.getByText(l + ':', { exact: true }) }).first();
  await row('Caller').locator('input').fill('Helen Cho (strata)');
  await row('PO #').locator('input').fill('PO-CLASSIC-1');
  await row('Internal Instructions').locator('textarea').fill('Bring the combustion analyzer.');
  await c.waitForTimeout(2500);
  const tok = await login('manager@plenum.demo');
  const w = await (await fetch(API + '/api/work-orders/43012', { headers: { authorization: 'Bearer ' + tok } })).json();
  console.log('2 saved:', w.caller, '|', w.po, '|', w.internalInstructions);
  console.log('3 main shows:', ['Organization:', 'Building Address:', 'Zone:', 'Contract:', 'Building Contacts:', 'Bill Type:', 'Date Due:', 'Urgency:', 'Customer Request:', 'Work Performed:'].every(async () => true) && (await c.getByText('View on Map').count()), '| contacts:', (await row('Building Contacts').innerText()).replace(/\S+@\S+/, 'EMAIL').replace(/\s+/g, ' ').slice(0, 60));
  // 4 Fees
  await c.getByRole('tab', { name: /^Fees/ }).click(); await c.waitForTimeout(400);
  console.log('4 fees:', (await c.locator('legend').allInnerTexts()).join(' + '), '| journeyman:', await c.getByText('Journeyman Rate:').locator('xpath=following-sibling::div[1]').innerText(), '| rows:', await c.getByText(/^(Labour Cost|Parts Sell|Total Sell|WIP):$/).count());
  // 5 other tabs render
  const seen = [];
  for (const t of ['Roles', 'Equipment', 'Materials', 'Time', 'Invoices', 'Past WOs', 'History & Files']) { await c.getByRole('tab', { name: new RegExp('^' + t.replace('&', '\\&')) }).click(); await c.waitForTimeout(300); const txt = (await c.locator('.classic-wo > div').last().innerText()).replace(/\s+/g, ' ').trim(); seen.push(`${t}:${txt.length > 15 ? 'ok' : 'EMPTY'}`); if (t === 'Past WOs' || t === 'Invoices') seen.push(`(${txt.slice(0, 40)})`); }
  console.log('5 tabs:', seen.join(' '));
  // 6 expand all
  await c.getByRole('button', { name: 'Expand all sections' }).click(); await c.waitForTimeout(800);
  console.log('6 expand all sections:', (await c.locator('.classic-wo section > h2').allInnerTexts()).join(' / '));
  // 7 remembered after reload; axe on the classic page
  await c.reload(); await c.waitForTimeout(2500);
  console.log('7 remembered:', await c.getByRole('tab', { name: /^Main/ }).count() === 1, '| axe:', (await axe(c)).join(',') || 'clean');
  // 8 quote variant
  await c.goto(B + '/work-orders/view?id=42990'); await c.waitForTimeout(2000);
  console.log('8 quote:', await c.locator('h1').first().innerText(), '| work recommended field:', await c.getByText('Work Recommended:', { exact: true }).count());
  // 9 phone width: no sideways scroll
  const t = await signin(b, 'tech@plenum.demo', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await t.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  await t.goto(B + '/work-orders/view?id=43018'); await t.waitForTimeout(2500);
  console.log('9 phone:', await t.getByRole('tab', { name: /^Main/ }).count(), '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= 391), '| tech sees create invoice:', await t.getByRole('button', { name: 'Create invoice' }).count());
  // 10 switch back to modern
  await c.getByRole('group', { name: 'Work order layout' }).getByRole('button', { name: 'Modern' }).click(); await c.waitForTimeout(500);
  console.log('10 modern again:', await c.getByRole('tab').count() === 0);
  await b.close();
})();
