// Issues (tech reports from a WO, office assigns/resolves, issue → quote, permissions) and document templates
// (settings, defaults by business unit, per-record pick, printed text with merge fields).
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const boot = async (tok) => (await fetch(API + '/api/bootstrap', { headers: { authorization: 'Bearer ' + tok } })).json();
const txt = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
(async () => {
  const b = await chromium.launch();
  // 1 issues list (office)
  const m = await signin(b, 'coordinator@plenum.demo');
  await m.goto(B + '/issues'); await m.waitForTimeout(1800);
  console.log('1 open issues:', (await m.locator('a[href^="/issues?id="] .font-medium').allInnerTexts()).join(' | '), '| safety banner:', await m.getByText(/open safety issue/).count());
  // 2 WO shows open issues at the site
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2000);
  const panel = m.getByRole('region', { name: 'Open issues at this site' });
  console.log('2 WO 43012 site issues:', (await panel.locator('li a').allInnerTexts()).join(' | '));
  // 3 tech reports an issue from a work order
  const t = await signin(b, 'tech@plenum.demo');
  await t.goto(B + '/work-orders/view?id=43018'); await t.waitForTimeout(2000);
  await t.getByRole('region', { name: 'Open issues at this site' }).getByRole('link', { name: 'Report issue' }).click(); await t.waitForTimeout(1500);
  await t.getByLabel("What's wrong").fill('Gym RTU-3 curb flashing lifting at the north edge');
  await t.getByLabel('Details').fill('Roofer should look before the rain; water staining on the gym ceiling tile below.');
  await t.getByLabel('Severity').selectOption('High');
  console.log('3 prefilled building:', await t.getByLabel('Building').locator('option:checked').innerText(), '| equipment picked:', await t.locator('button[aria-pressed="true"]').count(), '| office fields hidden:', await t.getByLabel('Owner').count() === 0);
  await t.getByRole('button', { name: 'Report issue' }).click(); await t.waitForTimeout(2500);
  const tok = await login('manager@plenum.demo');
  let srv = (await boot(tok)).issues; const ni = srv.find((x) => x.title.startsWith('Gym RTU-3 curb'));
  console.log('4 saved:', ni && `#${ni.id} ${ni.status} ${ni.severity} wo=${ni.woId} by ${ni.reportedBy} equip=${(ni.equipmentIds || []).join(',')}`);
  // 5 tech can't edit someone else's issue (UI + server)
  await t.goto(B + '/issues?id=1'); await t.waitForTimeout(1500);
  console.log('5 tech on issue #1: save button', await t.getByRole('button', { name: 'Save' }).count(), '| note:', await t.getByText('Only the office or the person who reported it').count());
  const tt = await login('tech@plenum.demo');
  const i1 = srv.find((x) => x.id === 1);
  const r1 = await fetch(API + '/api/simple/issues/1', { method: 'PUT', headers: { authorization: 'Bearer ' + tt, 'content-type': 'application/json' }, body: JSON.stringify({ ...i1, status: 'Resolved' }) });
  const r2 = await fetch(API + '/api/simple/issues/1', { method: 'PUT', headers: { authorization: 'Bearer ' + tt, 'content-type': 'application/json' }, body: JSON.stringify({ ...i1, reportedById: 1, status: 'Resolved' }) });
  console.log('6 tech PUT other issue:', r1.status, '| claiming it:', r2.status);
  // 7 office assigns and turns it into a quote
  await m.goto(B + `/issues?id=${ni.id}`); await m.waitForTimeout(1500);
  await m.getByLabel('Owner').selectOption({ label: 'Dana Whitfield' }); await m.getByLabel('Due').fill('2030-02-01');
  await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(1200);
  await m.getByRole('button', { name: 'Create quote' }).click(); await m.waitForTimeout(2000);
  console.log('7 quote form prefilled: request', (await m.locator('textarea').first().inputValue()).slice(0, 48), '| building', await m.locator('select').first().locator('option:checked').innerText());
  await m.getByRole('button', { name: 'Save draft' }).click(); await m.waitForTimeout(2500);
  const qid = Number(new URL(m.url()).searchParams.get('id'));
  srv = (await boot(tok)).issues; const after = srv.find((x) => x.id === ni.id);
  console.log('8 issue now:', after.status, '| quote linked:', after.quoteId === qid, '| owner', after.ownerId, after.due);
  // 9 resolve
  await m.goto(B + `/issues?id=${ni.id}`); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Resolve…' }).click(); await m.getByLabel('Resolution').fill(`Quoted on #${qid}; roofer booked.`); await m.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const res = (await boot(tok)).issues.find((x) => x.id === ni.id);
  console.log('9 resolved:', res.status, '| by', res.resolvedBy, '| at set:', !!res.resolvedAt, '| resolution:', res.resolution.replace(/\d+/, 'N'));
  // 10 doc templates in settings
  await m.goto(B + '/settings'); await m.waitForTimeout(2000);
  const sec = m.getByRole('region', { name: 'Document templates' });
  console.log('10 templates:', (await sec.locator('li .font-medium').allInnerTexts()).join(' | '));
  await sec.getByRole('button', { name: 'New template' }).click();
  await sec.getByLabel('Name').fill('Service quote terms'); await sec.getByLabel(/^Section/).selectOption('terms');
  await sec.getByLabel(/^Text/).fill('Valid until {valid_until}. Billed at {customer} service rates. Ref {wo}. {nonsense}');
  await sec.getByLabel('Use by default').check(); await sec.getByLabel(/^Only for contract type/).selectOption('Service');
  await sec.getByRole('button', { name: 'Save template' }).click(); await m.waitForTimeout(1500);
  console.log('11 saved on server:', (await boot(tok)).docTemplates.some((x) => x.name === 'Service quote terms' && x.isDefault && x.contractType === 'Service'));
  // 12 quote 42990 (Plumbing service contract 1003): defaults resolve; pick a scope template; print
  await m.goto(B + '/work-orders/view?id=42990'); await m.waitForTimeout(2000);
  const dp = m.getByRole('region', { name: 'Document text' });
  await dp.getByRole('button', { name: 'Choose' }).click();
  console.log('12 defaults:', (await dp.locator('select').evaluateAll((els) => els.map((e) => e.options[e.selectedIndex].text))).join(' | '));
  await dp.getByLabel(/^Scope of work/).selectOption({ label: 'Boiler replacement scope' }); await m.waitForTimeout(1200);
  await m.goto(B + '/print?doc=quote&id=42990'); await m.waitForTimeout(1800);
  const body = await m.locator('main, body').first().innerText();
  console.log('13 printed:', ['Thank you for the opportunity', 'Scope of work', 'Isolate and drain', 'Excludes: drywall', 'Billed at', '{nonsense}'].map((k) => `${k}=${body.includes(k)}`).join(' '), '| HVAC exclusions absent:', !body.includes('crane permits'), '| site merged:', body.includes('The Larchway (1180 Larch St'));
  // 14 leave a section out
  await m.goto(B + '/work-orders/view?id=42990'); await m.waitForTimeout(1800);
  await m.getByRole('region', { name: 'Document text' }).getByRole('button', { name: 'Choose' }).click();
  await m.getByRole('region', { name: 'Document text' }).getByLabel(/^Opening/).selectOption('0'); await m.waitForTimeout(1200);
  await m.goto(B + '/print?doc=quote&id=42990'); await m.waitForTimeout(1500);
  console.log('14 opening left out:', !(await m.locator('body').innerText()).includes('Thank you for the opportunity'));
  // 15 field report closing from default template
  await m.goto(B + '/print?doc=wo&id=43012'); await m.waitForTimeout(1500);
  console.log('15 field report closing:', (await m.locator('body').innerText()).includes("we'll come back at no charge: 604-555-0100"));
  await b.close();
})();
