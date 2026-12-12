// Parity release R16 (P3 organizations, people, contracts, maintenance): org short name (validated), vendor code and
// org lineage search, Last WO in an org's contracts grid; people search by org / building position, building, org
// type and duplicates; a contact's contract roles; contract team leader / has contacts search and the maintenance
// annual fee; profile due day (validated) and profile search by contract type, equipment type and any tech; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  const count = async () => { const t = (await m.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  // 1 org short name (Classic), API validation, name search finds it; vendor code and lineage filters
  { const d = await boot(); const o2 = d.orgs.find((o) => o.id === 2); delete o2.shortName; await put('/api/records/org/2', o2); const o3 = d.orgs.find((o) => o.id === 3); await put('/api/records/org/3', { ...o3, vendorCode: 'VND-R16' }); }
  await m.goto(B + '/orgs?id=2'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  await m.getByLabel('Org Name Short').fill('CedarPt R16'); await m.getByRole('button', { name: 'Save' }).first().click(); await m.waitForTimeout(2000);
  const o2 = (await boot()).orgs.find((o) => o.id === 2);
  const bad = (await put('/api/records/org/2', { ...o2, shortName: 'x'.repeat(41) })).status;
  await m.goto(B + '/search?e=org&f.name=CedarPt'); await m.waitForTimeout(2500); const byShort = await count();
  await m.goto(B + '/search?e=org&f.vendorCode=VND-R16'); await m.waitForTimeout(2000); const byVendor = await count();
  await m.goto(B + '/search?e=org&f.lineage=1'); await m.waitForTimeout(2000); const lin = await count();
  console.log('1 org short name:', o2.shortName, '| bad:', bad, '| name search:', byShort, '| vendor code:', byVendor, '| lineage under 1:', lin, '| axe:', (await axe(m)).join(',') || 'clean');

  // 2 Last WO in an organization's contracts grid
  await m.goto(B + '/orgs?id=1'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  await m.getByRole('tab', { name: /^Contracts/ }).first().click(); await m.waitForTimeout(800);
  console.log('2 contracts grid Last WO column:', await m.getByRole('columnheader', { name: 'Last WO' }).count() > 0);

  // 3 people: positions at an org and a building; search by them; duplicates
  { const d = await boot(); const p = d.people.find((x) => x.id === 40);
    await put('/api/records/contact/40', { ...p, positions: [{ id: 1, orgId: 2, position: 'Strata Manager', status: 'Active' }, { id: 2, buildingId: 101, position: 'Site Contact', status: 'Active' }] }); }
  const q = async (u) => { await m.goto(B + u); await m.waitForTimeout(2000); return count(); };
  console.log('3 people: org position', await q('/search?e=person&f.orgPos=Strata%20Manager'), '| building position', await q('/search?e=person&f.bldgPos=Site%20Contact'),
    '| building', await q('/search?e=person&f.bldg=101'), '| org type', await q('/search?e=person&f.orgType=Customer') > 0, '| duplicates', await q('/search?e=person&f.dups=yes'), '| axe:', (await axe(m)).join(',') || 'clean');

  // 4 contract roles: team leader and a contact on contract 1002; search; the contact's card lists the contract
  { const k = (await boot()).contracts.find((c) => c.id === 1002);
    const r = await put('/api/contracts/1002', { ...k, defaultRoles: [{ personId: 40, type: 'Property Contact', active: true, newWOs: true, pm: false }, { personId: 4, type: 'Team Leader', active: true, newWOs: false, pm: true }] });
    if (r.status !== 200) console.log('contract put', r.status, await r.text()); }
  const leader = await q('/search?e=contract&f.leader=4'); const hasC = await q('/search?e=contract&f.contacts=yes');
  await m.goto(B + '/people?id=40'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  const cr = m.locator('section').filter({ has: m.getByRole('heading', { name: /^Contract roles/ }) });
  console.log('4 contract roles: team leader search', leader, '| has contacts', hasC, '| on card:', await cr.count() > 0, await cr.getByRole('link', { name: '1002' }).count(), await cr.getByText('Property Contact').count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 5 maintenance annual fee on the contract (modern and Classic Fees)
  await m.goto(B + '/contracts/view?id=1002'); await m.waitForTimeout(2500); await layout(m, 'Modern');
  const fee = await m.getByLabel('Maintenance annual fee').innerText().catch(() => '');
  console.log('5 annual fee:', fee.replace(/\s+/g, ' ').trim());

  // 6 profile due day: editor field, API accepts 15 and refuses 40
  const p701 = (await boot()).profiles.find((p) => p.id === 701);
  const ok15 = (await put('/api/profiles/701', { ...p701, dueDay: 15 })).status; const bad40 = (await put('/api/profiles/701', { ...p701, dueDay: 40 })).status;
  await put('/api/profiles/701', p701);
  await m.goto(B + '/maintenance?id=701'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  const editBtn = m.getByRole('button', { name: /^Edit/ }).first(); if (await editBtn.count()) { await editBtn.click(); await m.waitForTimeout(500); }
  console.log('6 due day: field', await m.getByLabel('Due day').count() > 0, '| 15:', ok15, '| 40:', bad40);

  // 7 profile search (Classic): contract type, equipment type, any tech
  await m.goto(B + '/maintenance'); await m.waitForTimeout(2500); await layout(m, 'Classic');
  const has = async (l) => (await m.getByLabel(`${l}:`, { exact: true }).count()) > 0;
  const total = await m.locator('#classic-results tbody tr').count();
  const d7 = await boot(); const t = d7.people.find((p) => p.id === d7.profiles.find((x) => x.techIds.length > 1)?.techIds[1]);
  if (t) { await m.getByLabel('Any Tech:', { exact: true }).selectOption(t.name); await m.waitForTimeout(600); }
  const anyTech = await m.locator('#classic-results tbody tr').count();
  await m.getByLabel('Any Tech:', { exact: true }).selectOption(''); await m.getByLabel('Contract Type:', { exact: true }).selectOption('Installation'); await m.waitForTimeout(600);
  console.log('7 profile filters:', await has('Business Unit'), await has('Contract Type'), await has('Service Type'), await has('Equipment Type'), await has('Any Tech'), '| any tech narrows:', !t || anyTech < total, '| installation:', await m.locator('#classic-results tbody tr').count(), '| axe:', (await axe(m)).join(',') || 'clean');

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
