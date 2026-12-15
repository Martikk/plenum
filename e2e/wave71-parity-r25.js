// Parity release R25: maintenance profile History & Files (M-438); WO Schedule Colour on the dispatch board (M-124);
// staff KPI exclusion in Technician performance (M-550); "customer -*" latest-WO search shortcut (M-002);
// building Active flag, status search, new-work picker, Copy to new building (M-339); axe.
// deletes them; techs can't read them; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

const count = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); const t = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

(async () => {
  const demoTok = await login('manager@plenum.demo');
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(demoTok) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r25.example`; const pw = 'Colours-R25-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Colour Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [] }); }
  const staff = (await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] })).status;
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 M-438: notes on a maintenance profile
  { const pr = (await put('/api/profiles/1', { id: 1, name: 'Boiler PM', contractId: 0, buildingId: 1, months: [1, 7], techIds: [], equipmentIds: [], active: true, generated: [], hours: 2, description: '' })).status;
    const n = (await post('/api/record/profile/1/notes', { text: 'Gate code on the clipboard' })).status;
    await p.goto(B + '/maintenance?id=1'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('tab', { name: /History & Files/ }).first().click(); await p.waitForTimeout(1200);
    const shown = await p.getByRole('region', { name: 'Profile files & notes' }).getByText('Gate code on the clipboard').count();
    console.log('1 profile: saved', pr, '| note', n, '| shown', shown, '| staff', staff, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 2 M-124: Schedule Colour on the work order, used by Colour by › Work order
  { const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
    const start = new Date(); start.setHours(10, 0, 0, 0); const end = new Date(start.getTime() + 2 * 3600e3);
    const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned', start: start.toISOString(), end: end.toISOString() };
    const wo = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Boiler no heat', createdAt: new Date().toISOString() })).json();
    await p.goto(B + `/work-orders/view?id=${wo.id}`); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByLabel('Schedule Colour').selectOption({ label: 'Purple' }); await p.waitForTimeout(2500);
    const saved = (await boot()).workOrders.find((w) => w.id === wo.id)?.scheduleColor;
    const ax = (await axe(p)).join(',') || 'clean';
    await p.evaluate(() => localStorage.setItem('plenum-dispatch-color', 'wo'));
    await p.goto(B + '/dispatch'); await p.waitForTimeout(3000);
    const style = await p.locator(`a[href="/work-orders/view?id=${wo.id}"]`).first().getAttribute('style');
    console.log('2 schedule colour: saved', saved, '| board block purple', /--s-posted/.test(style ?? ''), '| axe:', ax); }

  // 3 M-550: KPI exclusion leaves a tech out of Technician performance
  { const listed = async () => { await p.goto(B + '/reports'); await p.waitForTimeout(3500); return p.locator('section').filter({ hasText: 'Technician performance' }).getByRole('cell', { name: 'Theo Tech', exact: true }).count(); };
    const before = await listed();
    await p.goto(B + '/admin'); await p.waitForTimeout(2500);
    const row = p.locator('li, tr').filter({ hasText: 'Theo Tech' }).first();
    await row.getByRole('button', { name: /Edit/ }).first().click(); await p.waitForTimeout(400);
    const sec = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Staff', exact: true }) });
    await sec.getByLabel('KPI exclusion').check(); await sec.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(2500);
    const flag = (await boot()).people.find((x) => x.id === 50)?.kpiExclude;
    console.log('3 KPI exclusion: listed before', before, '| saved', flag, '| listed after', await listed()); }

  // 4 M-339: building Active flag, status search, new-work picker, Copy to new building
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByLabel('Building Active').uncheck(); await p.getByRole('button', { name: 'Save', exact: true }).first().click(); await p.waitForTimeout(2500);
    const off = (await boot()).buildings.find((x) => x.id === 1)?.inactive;
    const badge = await p.getByText('Inactive', { exact: true }).count();
    const inact = await count(p, '/search?e=building&f.bstatus=Inactive');
    await p.goto(B + '/work-orders/new'); await p.waitForTimeout(2500);
    await p.getByLabel('Find building').click(); await p.getByLabel('Find building').fill('Harbour'); await p.waitForTimeout(400);
    const offered = await p.getByRole('option', { name: /Harbour Tower/ }).count();
    await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500);
    p.once('dialog', (d) => d.accept('Harbour Annex'));
    await p.getByRole('button', { name: 'Copy to new building' }).click(); await p.waitForTimeout(3000);
    const copy = (await boot()).buildings.find((x) => x.name === 'Harbour Annex');
    console.log('4 building: inactive saved', off, '| badge', badge > 0, '| status search', inact, '| offered for new work', offered, '| copy', !!copy && copy.address === '9 Quay St' && copy.orgId === 1 && !copy.inactive, '| opened', p.url().includes(`id=${copy?.id}`)); }

  // 5 M-002: "customer -*" opens the customer's latest work order (demo, read only)
  { const m = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(m, 'manager@plenum.demo', 'plenum-demo');
    const org = demo.orgs.find((o) => demo.workOrders.some((w) => w.kind === 'WO' && w.orgId === o.id));
    const latest = demo.workOrders.filter((w) => w.kind === 'WO' && w.orgId === org.id).sort((a, x) => x.createdAt.localeCompare(a.createdAt) || x.id - a.id)[0];
    await m.getByRole('button', { name: 'Search', exact: true }).click(); await m.waitForTimeout(300);
    await m.getByLabel('Search everything').fill(`${org.name.split(' ')[0].toLowerCase()}*-*`); await m.waitForTimeout(500);
    const hit = await m.getByRole('dialog', { name: 'Search' }).getByRole('button', { name: new RegExp(`\\b${latest.id} ·`) }).count();
    const ax = (await axe(m)).join(',') || 'clean';
    await m.keyboard.press('Enter'); await m.waitForTimeout(1500);
    console.log('5 latest WO shortcut: listed', hit > 0, '| Enter opens it', m.url().includes(`id=${latest.id}`), '| axe:', ax); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
