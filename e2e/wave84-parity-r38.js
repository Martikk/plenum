// Parity release R38: WO search by complex (M-068); Roles search Due / Others columns (M-213); Classic registers gain
// GPP columns — organizations Short Name / Lineage / Created (M-256), people Building(s) / Address / Created (M-291),
// maintenance profiles Start / Contract Status / Tech3 / Filter Change / Created (M-437); /equipment?tag= opens a
// unit by its tag (M-351); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const ymd = (d) => d.toLocaleDateString('en-CA');
const cell = async (table, rowText, header, keyHeader) => { const hs = (await table.locator('thead th').allInnerTexts()).map((x) => x.trim()); const rows = await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.trim())));
  const k = keyHeader ? hs.indexOf(keyHeader) : -1; const row = rows.find((cs) => (k >= 0 ? cs[k] === rowText : cs.includes(rowText))); if (!hs.includes(header)) return 'no column'; return row ? (row[hs.indexOf(header)] ?? '').trim() : 'no row'; };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r38.example`; const pw = 'Columns-R38-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Columns Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Holdings', shortName: 'HH', categories: ['Customer'] });
  await put('/api/records/org/2', { id: 2, name: 'Harbour Strata', parentId: 1, categories: ['Customer'] });
  await put('/api/records/org/3', { id: 3, name: 'Harbour Strata Sub', parentId: 2, categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Complex', orgId: 2, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/building/2', { id: 2, name: 'Harbour Tower B', orgId: 2, address: '11 Quay St', city: 'Vancouver', parentBuildingId: 1 });
  await put('/api/records/building/3', { id: 3, name: 'Cedar Court', orgId: 2, address: '40 Cedar Ave', city: 'Burnaby' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 2, coOrgId: undefined, buildingIds: [1, 2, 3], ratesTemplate: false, defaultRolePersonIds: [], active: true, start: '2026-01-01' });
  for (const [id, name, ini] of [[50, 'Theo Tech', 'TT'], [51, 'Sara Second', 'SS'], [52, 'Tim Third', 'T3']]) await put('/api/records/staff/' + id, { id, kind: 'staff', name, initials: ini, group: 'Journeyman', skills: [] });
  await put('/api/records/contact/60', { id: 60, kind: 'contact', name: 'Sam Site', initials: 'SM', orgId: 2, positions: [{ id: 1, buildingId: 1, position: 'Site Contact', status: 'Active' }, { id: 2, buildingId: 3, position: 'Caretaker', status: 'Active' }],
    mail: { street1: '500 Main St', city: 'Vancouver', province: 'BC', postal: 'V6A 1A1', country: 'Canada' } });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Boiler', tag: 'GPP-00417', manufacturer: 'Lochinvar', model: 'KNIGHT', serial: 'SN-1', location: 'Mech room', filters: '' });
  await put('/api/records/equipment/2', { id: 2, buildingId: 2, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-2', location: 'Roof', filters: '2 × 20x25x2 MERV 8' });
  await put('/api/records/equipment/3', { id: 3, buildingId: 3, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-3', location: 'Roof' });
  const prof = await put('/api/profiles/1', { id: 1, name: 'Tower B quarterly', contractId: 1001, buildingId: 2, months: [1, 4, 7, 10], hours: 3, techIds: [50, 51, 52], equipmentIds: [2], description: '', active: true, generated: [], createdAt: '2001-01-01T00:00:00Z' });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = (o) => ({ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, start: undefined, end: undefined, status: 'Assigned', skill: undefined, skillRequired: false, ...o });
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 2, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const due = ymd(new Date(Date.now() + 7 * 864e5));
  const w1 = await (await post('/api/work-orders', { ...base, buildingId: 1, customerRequest: 'Complex boiler', due, roles: [role({}), role({ id: 2, type: 'Secondary Tech', personId: 51 })] })).json();
  await post('/api/work-orders', { ...base, buildingId: 2, customerRequest: 'Tower RTU' });
  await post('/api/work-orders', { ...base, buildingId: 3, customerRequest: 'Cedar leak' });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const count = async (u) => { await p.goto(B + u); await p.waitForTimeout(2200); return (await p.locator('span:has-text("result")').first().innerText()).trim(); };

  // 1 M-068 + M-213
  { const cx = await count('/search?e=wo&f.complex=1'); const cedar = await count('/search?e=wo&f.complex=3');
    await count(`/search?e=role&f.woIds=${w1.id}`); const tb = p.locator('table').first();
    const others = await cell(tb, 'Primary Tech', 'Others', 'Role'); const dueCell = await cell(tb, 'Primary Tech', 'Due', 'Role');
    console.log('1 complex: Harbour Complex', cx, '| Cedar alone', cedar, '| roles Others', others, '| Due', dueCell === due, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 2 M-256: organizations (Classic)
  { await p.goto(B + '/orgs'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(800);
    const tb = p.locator('table').first();
    console.log('2 orgs: short name', await cell(tb, 'Harbour Holdings', 'Short Name', 'Organization'), '| lineage', await cell(tb, 'Harbour Strata Sub', 'Lineage', 'Organization'), '| created', /\d/.test(await cell(tb, 'Harbour Strata Sub', 'Created', 'Organization')), '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 M-291: people (Classic)
  { await p.goto(B + '/people'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(800);
    const tb = p.locator('table').first();
    console.log('3 people: buildings', await cell(tb, 'Sam Site', 'Building(s)', 'Person'), '| address', await cell(tb, 'Sam Site', 'Address', 'Person'), '| created', /\d/.test(await cell(tb, 'Sam Site', 'Created', 'Person')), '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 4 M-437: maintenance profiles (Classic); the created date is the server's
  { const saved = (await boot()).profiles.find((x) => x.id === 1);
    await p.goto(B + '/maintenance'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(800);
    const tb = p.locator('table').filter({ hasText: 'Tower B quarterly' }).first();
    console.log('4 profiles: saved', prof.status, '| server created date', !!saved?.createdAt && !saved.createdAt.startsWith('2001'), '| Tech3', await cell(tb, 'Tower B quarterly', 'Tech3', 'Profile'), '| Filter Change', await cell(tb, 'Tower B quarterly', 'Filter Change', 'Profile'),
      '| Contract Status', await cell(tb, 'Tower B quarterly', 'Contract Status', 'Profile'), '| Start', /\d/.test(await cell(tb, 'Tower B quarterly', 'Start', 'Profile')), '| axe:', (await axe(p)).join(',') || 'clean');
    await layout(p, 'Modern'); }

  // 5 M-351: open a unit by its tag
  { await p.goto(B + '/equipment?tag=gpp-00417'); await p.waitForTimeout(3000); const one = p.url().endsWith('/equipment?id=1');
    await p.goto(B + '/equipment?tag=RTU-1'); await p.waitForTimeout(2500); const many = await p.getByRole('heading', { name: /2 units have the tag/ }).count(); const links = await p.locator('main a[href^="/equipment?id="]').count();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/equipment?tag=NOPE-9'); await p.waitForTimeout(2500); const none = await p.getByText(/No unit has the tag/).count();
    console.log('5 tag lookup: one opens it', one, '| two listed', many > 0, links >= 2, '| unknown', none > 0, '| axe:', ax); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
