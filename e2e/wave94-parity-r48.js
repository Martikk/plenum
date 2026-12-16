// Parity release R48: on a phone the work order's roles, time, materials and invoices tables show as stacked cards
// (each cell with its column name) instead of scrolling sideways; desktop keeps the table (M-239); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r48.example`; const pw = 'Phone-R48-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Phone Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body) => fetch(API + path, { method: m, headers: H(t), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const start = new Date(Date.now() + 864e5).toISOString(), end = new Date(Date.now() + 864e5 + 72e5).toISOString();
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'No heat in suite 1204, tenant home after 3pm', roles: [{ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, start, end, status: 'Assigned', skill: undefined, skills: undefined, skillRequired: undefined, confirmRequestedAt: undefined, confirmedAt: undefined }],
    time: [{ id: 1, personId: 50, date: ymd(new Date()), hours: 2.5, type: 'Regular', note: 'Replaced igniter' }] })).json();

  const b = await chromium.launch();
  const check = async (vw) => { const ctx = await b.newContext({ viewport: { width: vw, height: 820 } }); const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('PE', e.message));
    await signIn(p, email, pw); await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(3000);
    const tb = p.getByRole('button', { name: /^Roles\s*\d*$/ }); if (await tb.count()) { await tb.first().click(); await p.waitForTimeout(800); }
    const roles = p.locator('table.tbl-stack').first();
    const info = await roles.evaluate((t) => ({ head: getComputedStyle(t.tHead).position, row: getComputedStyle(t.tBodies[0].rows[0]).display, label: t.tBodies[0].rows[0].cells[1]?.getAttribute('data-label') }));
    const page = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const tt = p.getByRole('button', { name: /^Time\s*\d*$/ }); if (await tt.count()) { await tt.first().click(); await p.waitForTimeout(800); }
    const time = await p.locator('table.tbl-stack').first().evaluate((t) => [...t.tBodies[0].rows[0].cells].map((c) => c.getAttribute('data-label')).filter(Boolean).slice(0, 3).join('/'));
    const ax = (await axe(p)).join(',') || 'clean'; await ctx.close();
    return `thead ${info.head} | row ${info.row} | person label ${info.label} | no sideways page scroll ${page} | time labels ${time} | axe: ${ax}`; };
  console.log('1 phone 375:', await check(375));
  console.log('2 desktop 1400:', await check(1400));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
