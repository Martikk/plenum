// Classic (GamePlanPro) layout on every record screen: one choice for the whole app, GPP search screens with filters,
// record cards with tabs, label-left forms that save to the server, technician limits, phone width, back to modern.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const boot = async (tok) => (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json();
const found = (p) => p.getByRole('status').filter({ hasText: / found/ }).first().innerText();
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const m = await signin(b, 'manager@plenum.demo');
  // 1 switch on Buildings; the choice applies to every screen
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Classic (GPP)' }).click(); await m.waitForTimeout(500);
  console.log('1 buildings:', await m.locator('h1').first().innerText(), '|', await found(m));
  await m.getByLabel('City').selectOption('Vancouver'); await m.getByRole('search').getByRole('button', { name: 'Search' }).click(); await m.waitForTimeout(400);
  console.log('2 city Vancouver:', await found(m), '| columns:', (await m.locator('table[aria-label="Buildings found"] th').allInnerTexts()).join(','));
  // 3 building card: tabs, edit access notes, Save → server
  await m.locator('table[aria-label="Buildings found"] a', { hasText: '101' }).click(); await m.waitForTimeout(1500);
  console.log('3 card:', await m.locator('h1').first().innerText(), '| tabs:', (await m.getByRole('tab').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '')).join(' / '));
  await m.getByLabel('Bldg Access').fill('Lockbox at P1 gate, code from concierge. Classic edit.');
  await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(2000);
  console.log('4 building saved:', (await boot(tok)).buildings.find((x) => x.id === 101).access);
  await m.getByRole('tab', { name: /^Equip/ }).click(); await m.waitForTimeout(300);
  console.log('5 equip tab rows:', await m.locator('table[aria-label="Equipment at this building"] tbody tr').count());
  // 6 organizations: same layout without switching again; edit phone
  await m.goto(B + '/orgs'); await m.waitForTimeout(1500);
  console.log('6 orgs:', await m.locator('h1').first().innerText());
  await m.goto(B + '/orgs?id=2'); await m.waitForTimeout(1500);
  await m.getByLabel('Phone', { exact: true }).fill('604-555-0199'); await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(2000);
  console.log('7 org saved:', (await boot(tok)).orgs.find((x) => x.id === 2).phone, '| tabs:', (await m.getByRole('tab').count()));
  // 8 person (customer contact): edit title
  await m.goto(B + '/people?id=42'); await m.waitForTimeout(1500);
  await m.getByLabel('Title', { exact: true }).fill('Facilities Lead (classic)'); await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(2000);
  console.log('8 person saved:', (await boot(tok)).people.find((x) => x.id === 42).title);
  // 9 contract Fees: response time
  await m.goto(B + '/contracts/view?id=1001'); await m.waitForTimeout(1500);
  await m.getByRole('tab', { name: /^Fees/ }).click(); await m.waitForTimeout(300);
  console.log('9 fees legends:', (await m.locator('legend').allInnerTexts()).join(' + '));
  await m.getByLabel('Response Time Hrs').fill('6'); await m.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(2000);
  console.log('10 contract saved:', (await boot(tok)).contracts.find((x) => x.id === 1001).responseTimeHrs);
  // 11 work-order search starts on open WOs; technician filter; quotes page starts on quotes
  await m.goto(B + '/work-orders'); await m.waitForTimeout(1500);
  const all = await found(m);
  await m.getByLabel('Technician').selectOption({ index: 1 }); await m.waitForTimeout(300);
  console.log('11 WO search:', await m.locator('h1').first().innerText(), '|', all, '→ one tech:', await found(m));
  await m.goto(B + '/quotes'); await m.waitForTimeout(1500);
  console.log('12 quotes start on:', await m.getByLabel('WO/Quote').inputValue(), '|', await found(m));
  // 13 invoices: status filter; card amounts
  await m.goto(B + '/invoices'); await m.waitForTimeout(1500);
  await m.getByLabel('Status').selectOption('Sent'); await m.waitForTimeout(300);
  console.log('13 invoices Sent:', await found(m));
  await m.goto(B + '/invoices?open=31002'); await m.waitForTimeout(1500);
  console.log('14 invoice card:', await m.locator('h1').first().innerText(), '| amount due shown:', await m.getByText('Amount Due:').count());
  // 15 maintenance: profiles due in April
  await m.goto(B + '/maintenance'); await m.waitForTimeout(1500);
  await m.getByLabel('Month').selectOption('Apr'); await m.waitForTimeout(300);
  console.log('15 profiles in April:', await found(m));
  // 16 equipment card + projects card
  await m.goto(B + '/equipment?id=501'); await m.waitForTimeout(1500);
  console.log('16 equipment:', await m.locator('h1').first().innerText(), '| tabs:', (await m.getByRole('tab').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '')).join(' / '));
  await m.goto(B + '/projects?id=2'); await m.waitForTimeout(1500);
  console.log('17 project tabs:', (await m.getByRole('tab').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '')).join(' / '));
  // 18 technician: read-only forms, rates disabled
  const t = await signin(b, 'tech@plenum.demo', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await t.evaluate(() => localStorage.setItem('plenum-wo-layout', 'classic'));
  await t.goto(B + '/buildings?id=101'); await t.waitForTimeout(2000);
  console.log('18 tech building: save buttons', await t.getByRole('button', { name: 'Save', exact: true }).count(), '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= 391));
  await t.goto(B + '/contracts/view?id=1001'); await t.waitForTimeout(2000);
  await t.getByRole('tab', { name: /^Fees/ }).click(); await t.waitForTimeout(300);
  console.log('19 tech rates disabled:', await t.getByLabel('Journeyman Rate').isDisabled(), '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= 391));
  // 20 back to modern from the organizations search
  await m.goto(B + '/orgs'); await m.waitForTimeout(1500);
  await m.getByRole('group', { name: 'Page layout' }).getByRole('button', { name: 'Modern' }).click(); await m.waitForTimeout(500);
  console.log('20 modern again:', await m.locator('h1').first().innerText(), '| on buildings too:', await (async () => { await m.goto(B + '/buildings'); await m.waitForTimeout(1500); return m.locator('h1').first().innerText(); })());
  // restore demo values
  const bd = await boot(tok);
  await fetch(API + '/api/records/building/101', { method: 'PUT', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify({ ...bd.buildings.find((x) => x.id === 101), access: 'Lockbox at P1 gate, code from concierge' }) });
  await b.close();
})();
