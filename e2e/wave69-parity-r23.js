// Parity release R23: WO search Any non-billable and GP% alerted; contract search Account issue and Created date (server
// stamp; followers kept through saves); organization Status filter; org card C/O column; Company Notices Alerts only; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const today = () => new Date().toISOString().slice(0, 10);

(async () => {
  const tok = await login('manager@plenum.demo');
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(m, 'manager@plenum.demo', 'plenum-demo');
  const count = async (u, p = m) => { await p.goto(B + u); await p.waitForTimeout(2200); const t = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  // 1 Any non-billable = the sum of the non-billable kinds (demo data, read only)
  { const nb = demo.workOrders.filter((w) => w.billType.startsWith('Non')).length;
    const n = await count('/search?e=wo&f.bill=nb');
    console.log('1 any non-billable matches the data:', n === nb, n > 0, '| axe:', (await axe(m)).join(',') || 'clean'); }

  // 2-4 a fresh company: contract created date, account issue, followers kept through a save; org status; C/O column; notices
  { const stamp = Date.now(); const email = `owner+${stamp}@r23.example`; const pw = 'Filters-R23-2026';
    const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Filters Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
    const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
    const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
    const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
    await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
    await put('/api/records/org/2', { id: 2, name: 'Bay Property Mgmt', categories: ['Customer'] });
    await put('/api/records/org/3', { id: 3, name: 'Old Strata', categories: ['Customer'], status: 'Defunct' });
    await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St' });
    const src = demo.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    const c1 = await (await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: 2, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], accountIssue: true, accountIssueNote: 'On hold' })).json();
    await post('/api/watch/contract/1001', { on: true });
    const stale = { ...c1, _v: undefined, watchers: [] };
    const saved = await (await put('/api/contracts/1001', { ...stale, createdAt: '2000-01-01T00:00:00Z' })).json();
    const bWatch = await post('/api/watch/building/1', { on: true }); void bWatch;
    await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', watchers: [] });
    const d = await boot();
    console.log('2 contract: created', c1.createdAt?.slice(0, 10) === today(), '| kept on save', saved.createdAt === c1.createdAt, '| followers kept through a stale save', JSON.stringify(d.contracts.find((x) => x.id === 1001).watchers), JSON.stringify(d.buildings.find((x) => x.id === 1).watchers));
    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signIn(p, email, pw);
    const issue = await count('/search?e=contract&f.issue=yes', p); const created = await count(`/search?e=contract&f.created.from=${today()}`, p);
    const defunct = await count('/search?e=org&f.status=Defunct', p); const active = await count('/search?e=org&f.status=Active', p);
    console.log('3 searches: account issue', issue, '| created today', created, '| org Defunct', defunct, '| Active', active);
    await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('tab', { name: /^Contracts/ }).first().click(); await p.waitForTimeout(500);
    const co = await p.getByRole('cell', { name: 'Bay Property Mgmt' }).count();
    await put('/api/simple/notices/1', { id: 1, text: 'Office closed Friday', alert: false, by: 'Olive', createdAt: new Date().toISOString() });
    await put('/api/simple/notices/2', { id: 2, text: 'Gas leak protocol updated', alert: true, by: 'Olive', createdAt: new Date().toISOString() });
    await p.goto(B + '/'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    const grid = p.getByRole('table', { name: 'Company notices' });
    const before = await grid.locator('tbody tr').count();
    await p.getByLabel('Alerts only').check(); await p.waitForTimeout(300);
    const after = await grid.locator('tbody tr').count(); const ax = (await axe(p)).join(',') || 'clean';
    console.log('4 org card C/O column', co, '| notices', before, '→ alerts only', after, '| axe:', ax); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
