// GPP catalogs and the remaining Classic screens: Equipment Types / Filter Definitions / Belts registers in Find,
// User Activity Stats (person × screen), Work order backlog on Reports, Classic Price Book (edit cost, add item),
// Classic Procedure Setups (new procedure), Classic Issues (open by default, filters, open a card), phone width, axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const boot = async (tok) => (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json();
const results = (p) => p.locator('#classic-results span.font-semibold').first().innerText();
const found = (p) => p.getByRole('status').filter({ hasText: / found/ }).first().innerText();
async function signin(b, email, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const m = await signin(b, 'manager@plenum.demo');
  await m.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  // 1 catalogs in Find
  await m.goto(B + '/search?e=etypes'); await m.waitForTimeout(1500);
  console.log('1 equipment types:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'), '| columns:', (await m.locator('#classic-results thead th').allInnerTexts()).slice(1).map((t) => t.replace(/ [↑↓]$/, '')).join(','));
  await m.getByLabel('Has a procedure:').selectOption('yes'); await m.waitForTimeout(300);
  console.log('2 types with a procedure:', /of [1-9]/.test(await results(m)));
  await m.goto(B + '/search?e=filters'); await m.waitForTimeout(1500);
  console.log('3 filters:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'), '|', /of [1-9]/.test(await results(m)));
  await m.goto(B + '/search?e=belts'); await m.waitForTimeout(1500);
  console.log('4 belts:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'), '|', /of [1-9]/.test(await results(m)));
  // 5 activity stats: person × screen with totals
  await m.goto(B + '/buildings?id=101'); await m.waitForTimeout(1200);
  await m.goto(B + '/search?e=activity'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Activity view' }).getByRole('button', { name: 'Stats' }).click(); await m.waitForTimeout(1500);
  const head = await m.locator('table[aria-label="User activity stats"] thead th').allInnerTexts();
  console.log('5 stats:', await m.locator('h1').first().innerText(), '| first/last column:', head[0], '/', head[head.length - 1], '| has Building:', head.includes('Building'), '| total row:', await m.locator('table[aria-label="User activity stats"] tfoot td').first().innerText());
  // 6 reports: live backlog
  await m.goto(B + '/reports'); await m.waitForTimeout(2500);
  const bl = m.getByRole('region', { name: 'Work order backlog' });
  console.log('6 backlog rows:', (await bl.locator('tbody td:first-child').allInnerTexts()).join(' | '));
  // 7 price book classic: change a cost, add an item
  await m.goto(B + '/pricebook'); await m.waitForTimeout(1500);
  console.log('7 price book:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'));
  await m.getByLabel('Catalog:').selectOption('Belts'); await m.waitForTimeout(300);
  const belts = await found(m);
  const first = m.locator('table[aria-label="Price Book found"] tbody tr').first();
  const name = (await first.locator('td').nth(1).innerText()).trim();
  await first.getByLabel(/^Unit cost for/).fill('12.34'); await first.getByLabel(/^Unit cost for/).blur(); await m.waitForTimeout(1800);
  console.log('8 belts', belts, '| cost saved:', (await boot(tok)).priceBook.find((x) => x.name === name)?.unitCost);
  const add = m.getByRole('region', { name: 'Add a price book item' });
  await add.getByLabel('Item').fill('Classic test fitting'); await add.getByLabel('Unit cost').fill('3.5');
  await add.getByRole('button', { name: /Add/ }).click(); await m.waitForTimeout(1800);
  console.log('9 item added:', (await boot(tok)).priceBook.some((x) => x.name === 'Classic test fitting'));
  // 10 procedure setups classic: new procedure
  await m.goto(B + '/procedures'); await m.waitForTimeout(1500);
  console.log('10 procedures:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'), '| has rows:', /^[1-9]/.test(await found(m)));
  await m.getByRole('button', { name: 'New procedure' }).click();
  await m.getByLabel('Name *').fill('Classic test checklist'); await m.getByLabel('Steps (one per line) *').fill('Check A\nRead B [psi 10–20]');
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(1800);
  await m.getByLabel('Name:').fill('Classic test'); await m.waitForTimeout(300);
  console.log('11 saved:', (await boot(tok)).procedures.some((x) => x.name === 'Classic test checklist'), '| row steps/readings:', (await m.locator('table[aria-label="Procedure Setups found"] tbody tr').first().locator('td').allInnerTexts()).slice(3, 5).join('/'));
  // 12 issues classic: open ones by default; open a card
  await m.goto(B + '/issues'); await m.waitForTimeout(1500);
  const openN = (await boot(tok)).issues.filter((i) => i.status === 'Open' || i.status === 'In progress').length;
  console.log('12 issues:', (await m.locator('h1').first().innerText()).replace(/\(\d+\)/, '(n)'), '| open by default:', (await found(m)) === `${openN} found`);
  await m.getByLabel('Open:').selectOption(''); await m.waitForTimeout(300);
  const all = await found(m);
  await m.locator('table[aria-label="Issues found"] tbody tr').first().locator('a').first().click(); await m.waitForTimeout(1500);
  console.log('13 all issues:', all, '| card url:', /\/issues\?id=\d+/.test(m.url()));
  console.log('14 axe price book:', await (async () => { await m.goto(B + '/pricebook'); await m.waitForTimeout(1500); return (await axe(m)).join(',') || 'clean'; })(), '| issues:', await (async () => { await m.goto(B + '/issues'); await m.waitForTimeout(1500); return (await axe(m)).join(',') || 'clean'; })());
  // 15 phone: tech on classic procedures and issues
  const t = await signin(b, 'tech@plenum.demo', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await t.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  await t.goto(B + '/procedures'); await t.waitForTimeout(1800);
  const w1 = await t.evaluate(() => document.documentElement.scrollWidth <= 391);
  await t.goto(B + '/issues'); await t.waitForTimeout(1800);
  console.log('15 tech phone: procedures width', w1, '| no New procedure:', (await t.getByRole('button', { name: 'New procedure' }).count()) === 0, '| issues width', await t.evaluate(() => document.documentElement.scrollWidth <= 391));
  // 16 back to modern on the price book
  await m.goto(B + '/pricebook'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Modern' }).click(); await m.waitForTimeout(400);
  console.log('16 modern:', await m.locator('h1').first().innerText());
  // 17 reports: billable hours by month, 12 months split service / maintenance / install
  await m.goto(B + '/reports'); await m.waitForTimeout(2500);
  const hm = m.getByRole('region', { name: 'Billable hours by month' });
  console.log('17 hours mix:', await hm.locator('tbody tr').count(), 'months | columns:', (await hm.locator('thead th').allInnerTexts()).slice(0, 5).join(','), '| footer:', await hm.locator('tfoot td').first().innerText());
  await b.close();
})();
