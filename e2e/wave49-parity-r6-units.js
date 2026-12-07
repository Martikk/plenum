// Parity release R6 (business units): each business unit can have its own letterhead (name, address, phone, email, GST,
// terms) and an export code. A contract's unit picks the header on its invoices, quotes, field reports and statements;
// export files and the QuickBooks Location column can carry the unit code (T-22); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', 'manager@plenum.demo'); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);

  const original = (await boot()).settings;
  { const st0 = original; const { unitProfiles, ...rest } = st0; void unitProfiles;   // start without Island (re-runs)
    await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...rest, businessUnits: (st0.businessUnits ?? []).filter((u) => u !== 'Island'), qbo: st0.qbo ? { ...st0.qbo, location: 'site' } : undefined }) }); }

  // 1 Settings: add the Island unit with its own letterhead and code
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  const bu = p.getByLabel('Business units (one per line)');
  await bu.fill((await bu.inputValue()) + '\nIsland');
  await p.locator('summary', { hasText: 'Island' }).click();
  await p.getByLabel('Island: Export code').fill('ISL');
  await p.getByLabel('Island: Name on documents').fill('Plenum Demo Mechanical — Island');
  await p.getByLabel('Island: Address').fill('2 Harbour Rd, Nanaimo BC');
  await p.getByLabel('Island: Phone').fill('250-555-0199');
  const sec = p.locator('section', { hasText: 'Company & documents' });
  await sec.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(2000);
  const st = (await boot()).settings;
  console.log('1 settings:', st.businessUnits.join(', '), '|', JSON.stringify(st.unitProfiles.Island), '| axe:', (await axe(p)).join(',') || 'clean');

  // 2 bad input is refused by the server
  const bad = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...st, unitProfiles: { Island: { code: 'way too long code for an export file' } } }) });
  const badKey = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...st, unitProfiles: { Island: { logoScript: '<x>' } } }) });
  console.log('2 validation:', bad.status, badKey.status);

  // 3 an Island contract's invoice prints the Island header; another unit's invoice keeps the company header
  const data = await boot();
  const c = data.contracts.find((x) => x.id === 1005);
  await fetch(API + '/api/contracts/1005', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...c, businessUnit: 'Island' }) });
  await p.goto(B + '/print?doc=invoice&id=31002'); await p.waitForTimeout(2500);
  const head = async () => (await p.getByLabel('Letterhead').innerText()).replace(/\s+/g, ' ');
  const island = await head();
  await p.goto(B + '/print?doc=invoice&id=31011'); await p.waitForTimeout(2000);
  const other = await head();
  console.log('3 invoice:', island, '| other unit keeps the company header:', !other.includes('Island') && other.length > 10, '| axe:', (await axe(p)).join(',') || 'clean');

  // 4 quote, field report and statement of the Island job
  await p.goto(B + '/print?doc=quote&id=43018'); await p.waitForTimeout(2000); const quote = await head();
  await p.goto(B + '/print?doc=wo&id=43018'); await p.waitForTimeout(2000); const wo = await head();
  const org = data.workOrders.find((w) => w.id === 43018).orgId;
  await p.goto(B + `/print?doc=statement&org=${org}&unit=Island`); await p.waitForTimeout(2000); const stmt = await head();
  const lines = await p.locator('tbody tr').count();
  console.log('4 quote:', quote.includes('Island'), '| field report:', wo.includes('Island'), '| statement:', stmt.includes('Island'), lines);

  // 5 exports carry the code: QuickBooks Location set to the business unit
  await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).settings, qbo: { dateFormat: 'dd/MM/yyyy', taxCode: 'GST', location: 'unit' } }) });
  const badLoc = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...(await boot()).settings, qbo: { dateFormat: 'dd/MM/yyyy', taxCode: 'GST', location: 'zone' } }) });
  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  console.log('5 QBO location:', (await boot()).settings.qbo.location, await p.getByLabel('Location column').inputValue(), '| bad:', badLoc.status);

  // restore the demo contract and settings (the next waves expect site names in QuickBooks Location)
  await fetch(API + '/api/contracts/1005', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...c }) });
  { const { unitProfiles, ...rest } = original; void unitProfiles;
    await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...rest, businessUnits: (original.businessUnits ?? []).filter((u) => u !== 'Island'), qbo: original.qbo ? { ...original.qbo, location: 'site' } : undefined }) }); }
  await b.close();
})();
