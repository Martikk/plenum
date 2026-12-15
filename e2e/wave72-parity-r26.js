// Parity release R26: GPS latitude/longitude filters on WO and role searches, role Created date (server stamp) (M-072/M-211);
// Estimate type PM proposal / Not quoted (M-060); Copy files between a WO and its quote (M-181); Settings voltage and filter lists
// suggested on units (M-664); Classic Home Role / Skills column (M-018); axe.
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
const today = () => new Date().toISOString().slice(0, 10);

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r26.example`; const pw = 'Gps-R26-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Gps Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver', lat: 49.285, lng: -123.115 });
  await put('/api/records/building/2', { id: 2, name: 'River Court', orgId: 1, address: '5 River Rd', city: 'Richmond', lat: 49.17, lng: -123.135 });
  { const src = demo.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1, 2], ratesTemplate: false, defaultRolePersonIds: [] }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned', createdAt: '2000-01-01T00:00:00Z' };
  const mk = async (bid, extra = {}) => (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: bid, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: `Job at ${bid}`, createdAt: new Date().toISOString(), ...extra })).json();
  const w1 = await mk(1); const w2 = await mk(2);
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 GPS boxes and role created date
  { const kept = await (await put(`/api/work-orders/${w1.id}`, { ...w1, roles: [{ ...w1.roles[0], createdAt: '1999-01-01T00:00:00Z' }] })).json();
    const stamped = w1.roles[0].createdAt?.slice(0, 10) === today() && kept.roles[0].createdAt === w1.roles[0].createdAt;
    const lat = await count(p, '/search?e=wo&f.lat.from=49.2&f.lat.to=49.3'); const ax = (await axe(p)).join(',') || 'clean';
    const lng = await count(p, '/search?e=wo&f.lng.from=-123.14&f.lng.to=-123.13');
    const rl = await count(p, '/search?e=role&f.lat.from=49.2&f.lat.to=49.3');
    const rc = await count(p, `/search?e=role&f.created.from=${today()}`);
    console.log('1 GPS: WO latitude box', lat, '| longitude box', lng, '| roles in box', rl, '| role created today', rc, '| role stamp server-side and kept', stamped, '| axe:', ax); }

  // 2 Estimate type: Not quoted and PM proposal
  { await mk(1, { kind: 'QO', quoteStatus: 'Draft', customerRequest: 'PM proposal', pmProposal: { months: [3, 9], hours: 2, pricePerVisit: 300 } });
    console.log('2 estimate type: not quoted', await count(p, '/search?e=wo&f.estimate=none'), '| PM proposal', await count(p, '/search?e=wo&f.estimate=pm')); }

  // 3 Copy files between a work order and its quote
  { const q = await mk(1, { kind: 'QO', quoteStatus: 'Draft', quoteId: w2.id, customerRequest: 'Follow-up quote' });
    await put(`/api/work-orders/${w2.id}`, { ...(await boot()).workOrders.find((w) => w.id === w2.id), quoteId: q.id });
    const up = (await post(`/api/work-orders/${w2.id}/files`, { name: 'site-photo.png', mime: 'image/png', data: Buffer.from('fake png').toString('base64') })).status;
    const unlinked = (await post(`/api/work-orders/${w1.id}/files/copy`, { from: w2.id })).status;
    await p.goto(B + `/work-orders/view?id=${q.id}`); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: /^Photos & files/ }).first().click(); await p.waitForTimeout(800);
    await p.getByRole('button', { name: `Copy files from #${w2.id}` }).click(); await p.waitForTimeout(1500);
    const msg = (await p.getByRole('status').filter({ hasText: 'copied' }).first().innerText().catch(() => '')).trim();
    const again = (await (await post(`/api/work-orders/${q.id}/files/copy`, { from: w2.id })).json()).copied;
    const n = (await (await fetch(API + `/api/work-orders/${q.id}/files`, { headers: H(t) })).json()).length;
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('3 copy files: uploaded', up, '| unlinked refused', unlinked, '|', msg, '| again copies', again, '| quote has', n, '| axe:', ax); }

  // 4 Settings lists suggested on a unit; Classic Home Role / Skills header
  { await p.goto(B + '/settings'); await p.waitForTimeout(2500);
    const cs = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Company & documents' }) });
    await cs.getByLabel('Voltages').fill('208\n575'); await cs.getByLabel('Filter sizes').fill('24x24x2'); await cs.getByLabel('Filter types').fill('MERV 11');
    await cs.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(2500);
    const st = (await boot()).settings;
    const bad = (await put('/api/settings', { ...st, voltages: Array(41).fill('1') })).status;
    await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Boiler', tag: 'B-1' });
    await p.goto(B + '/equipment?id=1'); await p.waitForTimeout(2500); await p.getByRole('button', { name: 'Edit', exact: true }).first().click(); await p.waitForTimeout(500);
    const lists = await p.evaluate(() => ['volt-list', 'flt-sizes', 'flt-types'].map((id) => [...(document.getElementById(id)?.querySelectorAll('option') ?? [])].map((o) => o.value).join(',')));
    await p.goto(B + '/'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('tab', { name: /^Your Assignments/ }).click().catch(() => {}); await p.waitForTimeout(400);
    const hdr = await p.getByRole('columnheader', { name: 'Role / Skills' }).count();
    console.log('4 lists saved', JSON.stringify([st.voltages, st.filterSizes, st.filterTypes]), '| too many refused', bad, '| on unit', JSON.stringify(lists), '| home Role / Skills', hdr > 0 || (await p.getByText('Nothing assigned to you.').count()) > 0); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
