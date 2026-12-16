// Parity release R40: Reports › My queues lists overdue date confirmations, unsent and follow-up quotes, open work
// orders by contract type and invoices by status, each assigned-to-you vs total (M-555); printable customer
// equipment list for a building or an organization with its sub-organizations, linked from the building and
// organization cards (M-367); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r40.example`; const pw = 'Queues-R40-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Queue Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Group', categories: ['Customer'] });
  await put('/api/records/org/2', { id: 2, name: 'Harbour East Strata', categories: ['Customer'], parentId: 1 });
  await put('/api/records/org/3', { id: 3, name: 'Other Owner Ltd', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/building/2', { id: 2, name: 'Harbour East', orgId: 2, address: '11 Quay St', city: 'Vancouver' });
  await put('/api/records/building/3', { id: 3, name: 'Elsewhere Plaza', orgId: 3, address: '1 Far Rd', city: 'Burnaby' });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-1', location: 'Roof', filterItems: [{ size: '20x25x2', type: 'MERV 8', qty: 2 }], beltItems: [{ code: 'A42', qty: 1 }], warrantyUntil: '2028-06-30' });
  await put('/api/records/equipment/2', { id: 2, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-OLD', manufacturer: 'Lennox', status: 'Inactive' });
  await put('/api/records/equipment/3', { id: 3, buildingId: 2, type: 'Fan coil', tag: 'FC-1', manufacturer: 'Trane', model: 'FC', serial: 'SN-3', location: 'Suite 4', filters: '1 × 16x20x1' });
  await put('/api/records/equipment/4', { id: 4, buildingId: 3, type: 'Boiler', tag: 'B-9', manufacturer: 'Viessmann' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1, 2], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const asked = new Date(Date.now() - 2 * 864e5).toISOString();
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, start: new Date(Date.now() + 3 * 864e5).toISOString(), end: new Date(Date.now() + 3 * 864e5 + 72e5).toISOString(), status: 'Assigned', skill: undefined, skillRequired: false, confirmRequestedAt: asked, confirmedAt: undefined };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'No heat', roles: [role] })).json();
  await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Draft', customerRequest: 'Old draft quote', createdAt: new Date(Date.now() - 10 * 864e5).toISOString() });
  await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Sent', quoteSentAt: new Date(Date.now() - 20 * 864e5).toISOString(), customerRequest: 'Quote to chase', createdAt: new Date(Date.now() - 21 * 864e5).toISOString() });
  const inv = (id, status) => put('/api/invoices/' + id, { id, woId: w.id, date: ymd(new Date()), status, progress: false, lines: [{ kind: 'Labour', description: 'Service call', amount: 120 }] });
  const s1 = (await inv(1, 'Draft')).status; const s2 = (await inv(2, 'Review Reqd')).status;

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 M-555: My queues
  { await p.goto(B + '/reports'); await p.waitForTimeout(3000);
    const q = p.getByRole('table', { name: 'My queues' });
    const total = (label) => cell(q, label, 'Total', 'Queue');
    const labels = (await q.locator('tbody tr td:first-child').allInnerTexts()).map((x) => x.trim());
    const want = ['Date confirmations overdue', 'Quotes not sent after 5 days', 'Quotes needing follow-up', 'Invoices · Draft', 'Invoices · Review Reqd', 'Invoices · Changes Reqd', 'Invoices · Approved'];
    const ctype = labels.filter((l) => l.startsWith('Active work orders · '));
    console.log('1 queues: invoices saved', s1, s2, '| rows present', want.every((x) => labels.includes(x)), '| confirm overdue', await total('Date confirmations overdue'), '| not sent', await total('Quotes not sent after 5 days'),
      '| follow-up', await total('Quotes needing follow-up'), '| draft', await total('Invoices · Draft'), '| review', await total('Invoices · Review Reqd'), '| by type', ctype.join(','), ctype.length ? await total(ctype[0]) : '-', '| axe:', (await axe(p)).join(',') || 'clean');
    await q.getByRole('link', { name: 'Date confirmations overdue' }).click(); await p.waitForTimeout(2500);
    const r = (await p.locator('span:has-text("result")').first().innerText()).trim();
    await p.goto(B + '/reports'); await p.waitForTimeout(2500); await p.getByRole('table', { name: 'My queues' }).getByRole('link', { name: 'Invoices · Draft' }).click(); await p.waitForTimeout(2500);
    const ri = (await p.locator('span:has-text("result")').first().innerText()).trim();
    console.log('  links: confirmations', r, '| invoices draft', ri); }

  // 2 M-367: equipment list by building and by organization
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500);
    const bl = p.getByRole('link', { name: 'Equipment list' }); const bh = await bl.count() ? await bl.first().getAttribute('href') : 'none';
    await p.goto(B + '/print?doc=equiplist&building=1'); await p.waitForTimeout(2500);
    const tb = p.getByRole('table', { name: 'Equipment list' });
    const tags1 = (await tb.locator('tbody tr').allInnerTexts()).map((x) => x.split('\t')[0].trim());
    const hdr1 = (await tb.locator('thead th').allInnerTexts()).map((x) => x.trim()).join('|');
    const f = await cell(tb, 'RTU-1', 'Filters', 'Tag'); const be = await cell(tb, 'RTU-1', 'Belts', 'Tag'); const wa = await cell(tb, 'RTU-1', 'Warranty', 'Tag');
    const ax1 = (await axe(p)).join(',') || 'clean';
    console.log('2 building: link', bh, '| rows', tags1.join(','), '| columns', hdr1, '| filters', f, '| belts', be, '| warranty', wa, '| axe:', ax1);
    await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(2500);
    const ol = p.getByRole('link', { name: 'Equipment list' }); const oh = await ol.count() ? await ol.first().getAttribute('href') : 'none';
    await p.goto(B + '/print?doc=equiplist&org=1'); await p.waitForTimeout(2500);
    const to = p.getByRole('table', { name: 'Equipment list' });
    const rows = (await to.locator('tbody tr').allInnerTexts()).map((x) => x.split('\t').slice(0, 2).map((y) => y.trim()).join(' '));
    const sub = (await p.getByText(/units? at \d+ buildings?/).first().innerText()).trim();
    console.log('  org: link', oh, '| rows', rows.join(','), '|', sub, '| axe:', (await axe(p)).join(',') || 'clean');
    await layout(p, 'Classic'); await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(2500);
    console.log('  classic org link', await p.getByRole('link', { name: 'Equipment list' }).count() > 0); await layout(p, 'Modern'); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
