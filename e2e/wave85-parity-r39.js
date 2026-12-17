// Parity release R39: Classic Home › Respond marks the role Responding (M-014); time hours -1000..1000, negative
// corrections allowed (M-160); time-off days count working days (M-222); "is not" on list filters (M-283); People ›
// Work order role filter (M-284); Equipment › filter size / type (M-343); profiles › Filter Changed (M-446);
// Reports › quotes not sent after 5 days and PM proposals awaiting a decision (M-548); axe.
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
// the next Friday at least 10 days out, as YYYY-MM-DD, plus the Monday after it
const fri = (() => { const d = new Date(Date.now() + 10 * 864e5); while (d.getDay() !== 5) d.setDate(d.getDate() + 1); return d; })();
const mon = new Date(fri.getTime() + 3 * 864e5);

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r39.example`; const pw = 'Respond-R39-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Respond Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/contact/60', { id: 60, kind: 'contact', name: 'Pat Property', initials: 'PP', orgId: 1 });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-1', location: 'Roof', filters: '2 × 20x25x2 MERV 8', filterItems: [{ size: '20x25x2', type: 'MERV 8', qty: 2 }], filtersChangedAt: '2027-01-15T10:00:00Z' });
  await put('/api/records/equipment/2', { id: 2, buildingId: 1, type: 'Fan coil', tag: 'FC-1', manufacturer: 'Trane', model: 'FC', serial: 'SN-2', location: 'Suite 4', filters: '1 × 16x20x1', filterItems: [{ size: '16x20x1', qty: 1 }] });
  await put('/api/profiles/1', { id: 1, name: 'Tower quarterly', contractId: 1001, buildingId: 1, months: [1, 4, 7, 10], hours: 3, techIds: [50], equipmentIds: [1, 2], description: '', active: true, generated: [] });
  const me = (await boot()).people.find((x) => x.name === 'Olive Owner');
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = (o) => ({ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: me.id, start: new Date(Date.now() + 864e5).toISOString(), end: new Date(Date.now() + 864e5 + 72e5).toISOString(), status: 'Assigned', skill: undefined, skillRequired: false, ...o });
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'No heat', roles: [role({}), role({ id: 2, type: 'Property Contact', personId: 60, start: undefined, end: undefined, status: 'Holding' })] })).json();
  const old = new Date(Date.now() - 10 * 864e5).toISOString();
  await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Draft', customerRequest: 'Old draft quote', createdAt: old });
  await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Sent', quoteSentAt: new Date().toISOString(), customerRequest: 'PM proposal', pmProposal: { months: [3, 9], hours: 2, pricePerVisit: 300 } });

  // 2 M-160 (API): negative correction allowed, out-of-range and non-numbers refused
  const cur = (await boot()).workOrders.find((x) => x.id === w.id);
  const neg = (await put('/api/work-orders/' + w.id, { ...cur, time: [{ id: 1, personId: 50, date: ymd(new Date()), hours: 3, type: 'Regular' }, { id: 2, personId: 50, date: ymd(new Date()), hours: -1, type: 'Regular', note: 'correction' }] })).status;
  const cur2 = (await boot()).workOrders.find((x) => x.id === w.id);
  const big = (await put('/api/work-orders/' + w.id, { ...cur2, time: [...cur2.time, { id: 3, personId: 50, date: ymd(new Date()), hours: 5000, type: 'Regular' }] })).status;
  const nan = (await put('/api/work-orders/' + w.id, { ...cur2, time: [...cur2.time, { id: 3, personId: 50, date: ymd(new Date()), hours: '2', type: 'Regular' }] })).status;

  // time off Fri–Mon with the Monday a company stat holiday → 1 working day
  await put('/api/simple/timeoff/901', { id: 901, personId: 0, kind: 'Stat holiday', start: ymd(mon), end: ymd(mon), note: 'Family Day' });
  await put('/api/simple/timeoff/902', { id: 902, personId: 50, kind: 'Vacation', start: ymd(fri), end: ymd(mon), status: 'Requested', requestedAt: new Date().toISOString(), requestedBy: 'Theo Tech', skipEmail: true });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const count = async (u) => { await p.goto(B + u); await p.waitForTimeout(2200); return (await p.locator('span:has-text("result")').first().innerText()).trim(); };

  // 1 M-014: Classic Home › Respond
  { await p.goto(B + '/'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(800);
    const btn = p.getByRole('link', { name: 'Respond', exact: true }).first(); const had = await btn.count(); const ax = (await axe(p)).join(',') || 'clean';
    await btn.click(); await p.waitForTimeout(2500);
    const r = (await boot()).workOrders.find((x) => x.id === w.id).roles.find((x) => x.id === 1);
    console.log('1 respond: button', had > 0, '| status', r.status, '| opened WO', p.url().includes('/work-orders/view?id=' + w.id), '| axe:', ax); await layout(p, 'Modern'); }

  console.log('2 hours: negative correction', neg, '| 5000 refused', big === 403 || big === 400, '| text refused', nan === 403 || nan === 400);

  // 3 M-222: working days
  { const sd = await count('/search?e=timeoff&f.worker=50'); const tb = p.locator('table').first(); const d = await cell(tb, 'Vacation', 'Time Off Days', 'Type');
    await p.goto(B + '/dispatch'); await p.waitForTimeout(2500); await p.getByRole('button', { name: /^Time off/ }).first().click(); await p.waitForTimeout(800);
    const pending = await p.getByText(/\(1 working day\)/).count();
    console.log('3 working days: search', sd, d, '| pending list', pending > 0, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 4 M-283 + M-284: is not; work order role
  { const all = await count('/search?e=person'); const notStaff = await count('/search?e=person&f.kind=staff&f.kind.not=1');
    const op = await p.getByLabel('Category: is or is not').inputValue().catch(() => 'missing'); const ax = (await axe(p)).join(',') || 'clean';
    const pc = await count('/search?e=person&f.woRole=Property%20Contact'); const pt = await count('/search?e=person&f.woRole=Primary%20Tech');
    console.log('4 people: all', all, '| not staff', notStaff, '| operator', op, '| Property Contact', pc, '| Primary Tech', pt, '| axe:', ax); }

  // 5 M-343: equipment by filter size / type
  { const s1 = await count('/search?e=equipment&f.fSize=20x25x2'); const s2 = await count('/search?e=equipment&f.fType=MERV%208'); const s3 = await count('/search?e=equipment&f.fSize=20x25x2&f.fSize.not=1');
    console.log('5 filters: size', s1, '| type', s2, '| not size', s3, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 6 M-446: profile's latest filter change (Classic)
  { await p.goto(B + '/maintenance'); await p.waitForTimeout(2500); await layout(p, 'Classic'); await p.waitForTimeout(800);
    const tb = p.locator('table').filter({ hasText: 'Tower quarterly' }).first();
    console.log('6 profile filter changed:', await cell(tb, 'Tower quarterly', 'Filter Changed', 'Profile'), '| axe:', (await axe(p)).join(',') || 'clean'); await layout(p, 'Modern'); }

  // 7 M-548: Reports › Quote pipeline extras
  { await p.goto(B + '/reports'); await p.waitForTimeout(3500);
    const ul = p.getByRole('list', { name: 'Quotes needing attention now' }); const txt = (await ul.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    console.log('7 quote backlog:', txt, '| axe:', (await axe(p)).join(',') || 'clean'); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
