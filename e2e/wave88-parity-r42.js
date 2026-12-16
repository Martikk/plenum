// Parity release R42: a role can need several skills, ticked on the work order with a Mandatory switch; techs
// without all mandatory skills can't take the job from the pool (server rule), dispatch suggests and search
// finds roles by any of their skills (M-137); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r42.example`; const pw = 'Skills-R42-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Skill Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async (tok = t) => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Gina Gas', initials: 'GG', group: 'Journeyman', skills: ['Gas Fitter A'] });
  await put('/api/records/staff/51', { id: 51, kind: 'staff', name: 'Bo Both', initials: 'BB', group: 'Journeyman', skills: ['Gas Fitter A', 'Backflow Ticket'] });
  const techTok = async (pid, name) => { const e = `${name}+${stamp}@mock.example`; await post('/api/users', { email: e, password: 'Temp-Tech-2026', personId: pid, role: 'tech' }); const t0 = await login(e, 'Temp-Tech-2026'); await post('/api/me/password', { current: 'Temp-Tech-2026', next: 'Tech-R42-2026!' }, t0); return login(e, 'Tech-R42-2026!'); };
  const gina = await techTok(50, 'gina'); const bo = await techTok(51, 'bo');
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: undefined, start: undefined, end: undefined, status: 'Posted', skill: undefined, skills: undefined, skillRequired: undefined, confirmRequestedAt: undefined, confirmedAt: undefined };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'Gas boiler and backflow test', roles: [role] })).json();

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 office ticks two skills and Mandatory on the role
  { await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(3000);
    { const tb = p.getByRole('button', { name: /^Roles\s*\d*$/ }); if (await tb.count()) await tb.first().click(); } await p.waitForTimeout(800);
    await p.getByText('Skills…').first().click(); await p.waitForTimeout(400);
    const fs1 = p.getByRole('group', { name: 'Skills needed for Primary Tech' });
    await fs1.getByLabel('Gas Fitter A').check(); await p.waitForTimeout(1200);
    await fs1.getByLabel('Backflow Ticket').check(); await p.waitForTimeout(1200);
    await fs1.getByLabel('Mandatory').check(); await p.waitForTimeout(2500);
    const ax = (await axe(p)).join(',') || 'clean';
    const r = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    const shown = (await p.locator('summary').filter({ hasText: 'Gas Fitter A' }).first().innerText()).trim();
    console.log('1 edit: saved skills', JSON.stringify(r.skills), '| mandatory', r.skillRequired, '| shown', shown, '| axe:', ax); }

  // 2 pool: Gina (gas only) is refused, Bo (both) takes it
  { const cur = (await boot(gina)).workOrders.find((x) => x.id === w.id);
    const g = await put('/api/work-orders/' + w.id, { ...cur, roles: cur.roles.map((r) => ({ ...r, personId: 50, status: 'Holding' })) }, gina); const gm = (await g.json().catch(() => ({}))).error;
    const cur2 = (await boot(bo)).workOrders.find((x) => x.id === w.id);
    const bs = (await put('/api/work-orders/' + w.id, { ...cur2, roles: cur2.roles.map((r) => ({ ...r, personId: 51, status: 'Holding' })) }, bo)).status;
    const after = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    console.log('2 pool: gina', g.status, gm, '| bo', bs, '| holder', after.personId); }

  // 3 search roles by either skill
  { const n = async (u) => { await p.goto(B + u); await p.waitForTimeout(2200); return (await p.locator('span:has-text("result")').first().innerText()).trim(); };
    console.log('3 search: backflow', await n('/search?e=role&f.skill=' + encodeURIComponent('Backflow Ticket')), '| gas', await n('/search?e=role&f.skill=' + encodeURIComponent('Gas Fitter A')), '| controls', await n('/search?e=role&f.skill=' + encodeURIComponent('Controls Tech'))); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
