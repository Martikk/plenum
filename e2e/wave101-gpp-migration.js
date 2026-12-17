// GamePlanPro migration: /api/import with migrate:true keeps closed work orders closed (and out of the bootstrap when
// old), loads staff, invoices, maintenance profiles and time off; only a user administrator may run it; large answers
// are gzip-compressed; a company too big for localStorage keeps its device copy in IndexedDB and still opens.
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
  const stamp = Date.now(); const email = `owner+${stamp}@mig.example`; const pw = 'Migrate-2026-ok';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Mig Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const imp = (kind, items, migrate = true, tok = t) => fetch(API + '/api/import', { method: 'POST', headers: H(tok), body: JSON.stringify({ kind, items, migrate }) });
  const old = '2024-03-01T18:00:00.000Z';
  const st = [];
  st.push((await imp('org', [{ id: 10, name: 'Harbour Strata', category: 'Customer' }])).status);
  st.push((await imp('building', [{ id: 20, name: 'Harbour Tower', address: '9 Quay St', city: 'Vancouver', orgId: 10 }])).status);
  st.push((await imp('staff', [{ id: 30, name: 'Sam Tech', initials: 'ST', group: 'Journeyman' }])).status);
  st.push((await imp('contract', [{ id: 40, type: 'Service', serviceType: 'Plumbing', orgId: 10, buildingIds: [20], start: '2024-01-01', active: true, allInclusive: false, poRequired: false, rates: { journeyman: 142, apprentice: 95, travel: 0, travelHoursCap: 0 }, installationMarkup: 0, subtradeMarkup: 0, quoteMarkup: 0, materialMarkup: 0, lockRates: false, ratesTemplate: false }])).status);
  const wo = (id, closed, createdAt) => ({ id, kind: 'WO', name: `WO ${id}`, contractId: 40, buildingId: 20, orgId: 10, equipmentIds: [], createdAt, urgency: 'Medium', billType: 'Billable', estimate: 'Firm Price', pricePending: false, customerRequest: 'No hot water', closed,
    milestones: closed ? { closed: { at: createdAt } } : {}, roles: [{ id: 1, type: 'Primary Tech', personId: 30, status: 'Complete', start: createdAt }], time: [{ id: 1, personId: 30, date: createdAt.slice(0, 10), hours: 2, type: 'Regular' }], quotedTime: [], materials: [], quotedMaterials: [], history: [{ id: 1, at: createdAt, by: 'GamePlanPro', kind: 'Note', text: 'Imported' }] });
  st.push((await imp('wo', [wo(5001, true, old), wo(5002, false, old)])).status);
  st.push((await imp('invoice', [{ id: 7001, woId: 5001, date: '2024-03-02', status: 'Paid', progress: false, lines: [{ kind: 'Labour', description: 'Labour', amount: 284 }], qboExportedAt: old }])).status);
  st.push((await imp('profile', [{ id: 8001, name: 'Harbour PM', contractId: 40, buildingId: 20, months: [3, 9], hours: 4, techIds: [30], equipmentIds: [], description: '', active: true, generated: ['2024-03'] }])).status);
  st.push((await imp('timeoff', [{ id: 9001, personId: 30, start: '2024-07-01', end: '2024-07-05', kind: 'Vacation' }])).status);
  const boot = await (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const recWos = boot.workOrders.map((w) => w.id).sort().join(',');
  const old1 = await (await fetch(API + '/api/work-orders/5001', { headers: H(t) })).json();
  console.log('1 loaded:', st.join(','), '| bootstrap work orders:', recWos, '| old closed one on request:', old1.closed, old1.roles?.[0]?.personId, '| staff:', boot.people.find((p) => p.id === 30)?.kind, '| profile:', boot.profiles.length, '| time off:', boot.timeOff.length);

  // 2 without migrate the migration-only kinds are refused, and a plain WO import still opens work orders
  const plain = await imp('staff', [{ id: 31, name: 'Pat', group: 'Office' }], false);
  await imp('wo', [wo(5003, true, old)], false);
  const w3 = await (await fetch(API + '/api/work-orders/5003', { headers: H(t) })).json();
  // a dispatcher can't migrate
  await fetch(API + '/api/records/staff/32', { method: 'PUT', headers: H(t), body: JSON.stringify({ id: 32, name: 'Dee Dispatch', group: 'Office' }) });
  await fetch(API + '/api/users', { method: 'POST', headers: H(t), body: JSON.stringify({ email: `dee+${stamp}@mig.example`, password: 'Dispatch-2026-x', personId: 32, role: 'dispatcher' }) });
  const dt = await login(`dee+${stamp}@mig.example`, 'Dispatch-2026-x');
  const disp = await imp('org', [{ id: 11, name: 'X', category: 'Customer' }], true, dt);
  console.log('2 staff without migrate:', plain.status, '| plain WO import closed:', w3.closed, '| dispatcher migrate:', disp.status);

  // 3 gzip for a large answer
  const big = []; for (let i = 0; i < 400; i++) big.push({ id: 100 + i, buildingId: 20, type: 'Boiler', tag: `B-${i}`, notes: 'x'.repeat(200) });
  await imp('equipment', big);
  const raw = await fetch(API + '/api/bootstrap', { headers: { ...H(t), 'accept-encoding': 'gzip' } });
  console.log('3 bootstrap encoding:', raw.headers.get('content-encoding'));

  // 4 the app opens when the device copy is too big for localStorage (IndexedDB fallback)
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await ctx.addInitScript(() => { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'plenum-demo-v1' && v.length > 2000) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } return orig.call(this, k, v); }; });
  await signIn(p, email, pw);
  await p.goto(B + '/work-orders'); await p.waitForTimeout(3500);
  const mark = await p.evaluate(() => localStorage.getItem('plenum-demo-v1'));
  await p.reload(); await p.waitForTimeout(3500);
  const listed = await p.getByText('No hot water').count();
  const toast = await p.getByText(/exceeded the quota/).count();
  console.log('4 device copy:', mark, '| work orders after reload:', listed > 0, '| quota error shown:', toast, '| page errors:', errs.length);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
