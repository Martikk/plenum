// Parity release R14 (P3 record fields and filters): equipment voltage / phase / economizer / year mfg; organization
// website, phone 2 and physical address (copy from mailing) and a Duplicates filter; contact second email and address;
// staff email signature in drafts; contract name suffix and Credit approved / Auto-renew / Internal / KPI exclusion
// flags (KPIs skip excluded contracts); time-off paid date; invoice Service type and WO closed date; building contract
// business unit / status; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); if (await g.count()) { await g.getByRole('button', { name: l }).click(); await p.waitForTimeout(600); } };

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  const count = async () => (await m.locator('span:has-text("result")').first().innerText()).trim();

  // 1 equipment electrical data: edit on the spec sheet, filter in Advanced search, validated by the API
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  const specs = m.locator('section').filter({ has: m.getByRole('heading', { name: /Specifications/ }) });
  await specs.getByRole('button', { name: 'Edit' }).click();
  await specs.getByLabel('Voltage').fill('575'); await specs.getByLabel('Phase').selectOption('3'); await specs.getByLabel('Economizer').selectOption('Yes'); await specs.getByLabel('Year mfg').fill('2014');
  await specs.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const shown = await specs.getByText('3-phase').count();
  const e506 = (await boot()).equipment.find((e) => e.id === 506);
  const badEq = (await put('/api/records/equipment/506', { ...e506, phase: '2' })).status;
  await m.goto(B + '/search?e=equipment&f.economizer=yes&f.phase=3'); await m.waitForTimeout(2500);
  console.log('1 equipment saved:', e506.voltage, e506.phase, e506.economizer, e506.mfgYear, '| shown:', shown > 0, '| bad phase:', badEq, '| search:', await count(), '| axe:', (await axe(m)).join(',') || 'none');

  // 2 organization website, phone 2, physical address copied from mailing; duplicates filter
  await m.goto(B + '/orgs?id=5'); await m.waitForTimeout(2000); await layout(m, 'Modern');
  await m.getByRole('button', { name: /^Edit/ }).first().click(); await m.waitForTimeout(300);
  await m.getByLabel('Website').fill('cedarpoint.example'); await m.getByLabel('Phone 2').fill('604-555-0199');
  const mailSet = m.locator('fieldset').filter({ has: m.locator('legend', { hasText: /^Mailing address/ }) });
  if (!(await mailSet.getByLabel('Street 1').inputValue())) { await mailSet.getByLabel('Street 1').fill('100 Demo St'); await mailSet.getByLabel('City').fill('Vancouver'); await mailSet.getByLabel('Postal code').fill('V6B 1A1'); }
  await m.getByRole('button', { name: 'Copy from mailing address' }).click();
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const o5 = (await boot()).orgs.find((o) => o.id === 5);
  const header = await m.getByRole('link', { name: 'cedarpoint.example' }).count() + await m.getByText(/^Physical:/).count();
  const badWeb = (await put('/api/records/org/5', { ...o5, web: 'not a site' })).status;
  const d0 = await boot();
  const dupName = d0.orgs.find((o) => o.id === 6).name.toUpperCase() + ' Ltd.';
  const newId = Math.max(...d0.orgs.map((o) => o.id)) + 1;
  const dupRes = await put('/api/records/org/' + newId, { id: newId, name: dupName, category: 'Customer' });
  await m.goto(B + '/search?e=org&f.dups=yes'); await m.waitForTimeout(2500);
  const dupRows = await m.locator('tbody tr').count();
  console.log('2 org web/phone2/physical:', o5.web, o5.phone2, !!o5.physical && o5.physical.street1 === o5.mail.street1, '| header:', header, '| bad web:', badWeb, '| duplicates listed:', dupRes.ok ? dupRows >= 2 : 'no-create ' + dupRes.status);

  // 3 contact second email and address; staff signature closes email drafts
  const c = d0.people.find((p) => p.kind === 'contact' && p.email && !p.anonymizedAt);
  const okC = (await put('/api/records/contact/' + c.id, { ...c, email2: 'alt@contact.example', mail: { street1: '5 Side Rd', city: 'Burnaby', province: 'BC', postal: 'V5H 2A1', country: 'Canada' } })).status;
  const badC = (await put('/api/records/contact/' + c.id, { ...c, email2: 'nope' })).status;
  await m.goto(B + '/people?id=' + c.id); await m.waitForTimeout(2000); await layout(m, 'Modern');
  const cShown = await m.getByText('alt@contact.example').count();
  const me = d0.people.find((p) => p.id === 22);
  const okS = (await put('/api/records/staff/22', { ...me, signature: 'Morgan Hale\nCoordination Manager' })).status;
  await m.reload(); await m.waitForTimeout(2500);
  await m.getByRole('button', { name: /^Email/ }).first().click(); await m.waitForTimeout(800);
  const body = await m.locator('textarea').last().inputValue();
  console.log('3 contact email2/address:', okC, badC, cShown > 0, '| staff signature:', okS, '| draft ends with it:', /Coordination Manager$/.test(body), '| axe:', (await axe(m)).join(',') || 'none');
  await m.keyboard.press('Escape');

  // 4 contract flags: saved, validated, searchable; excluded contracts leave KPIs
  const k = d0.contracts.find((x) => x.id === 1001);
  const okK = (await put('/api/contracts/1001', { ...k, nameSuffix: 'Tower A', autoRenew: true, creditApproved: true, internal: true, kpiExclude: true })).status;
  const badK = (await put('/api/contracts/1001', { ...k, autoRenew: 'yes' })).status;
  await m.goto(B + '/search?e=contract&f.autoRenew=yes&f.kpiExcl=yes'); await m.waitForTimeout(2500);
  const kRows = await count();
  await m.goto(B + '/search?e=wo&f.internal=yes'); await m.waitForTimeout(2500);
  const internalWO = await count(); const expect = (await boot()).workOrders.filter((w) => w.contractId === 1001).length;
  await m.goto(B + '/contracts/view?id=1001'); await m.waitForTimeout(2000);
  const suffix = await m.getByText(/– Tower A/).count();
  await put('/api/contracts/1001', k);
  console.log('4 contract flags:', okK, badK, '| contract search:', kRows, '| internal WOs match:', internalWO === `${expect} result${expect === 1 ? '' : 's'}`, '| suffix shown:', suffix > 0);

  // 5 time-off paid date (office only); invoice service type + WO closed date; building contract status
  const t = d0.timeOff.find((x) => x.personId !== 0);
  const okT = (await put('/api/simple/timeoff/' + t.id, { ...t, paidDate: '2027-01-15' })).status;
  const badT = (await put('/api/simple/timeoff/' + t.id, { ...t, paidDate: 'soon' })).status;
  await m.goto(B + '/search?e=timeoff&f.paid=2027-01-15'); await m.waitForTimeout(2500);
  const tRows = await count();
  await m.goto(B + '/search?e=invoice&f.service=HVAC'); await m.waitForTimeout(2500);
  const invSvc = await count();
  await m.goto(B + '/search?e=building&f.cstatus=Active'); await m.waitForTimeout(2500);
  console.log('5 paid date:', okT, badT, '| search:', tRows, '| invoice service type:', /result/.test(invSvc), '| buildings with an active contract:', await count(), '| axe:', (await axe(m)).join(',') || 'none');
  await b.close();
})();
