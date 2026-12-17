// Parity release R52: QuickBooks export takes sent/paid invoices and approved credit notes only — an approved invoice
// waits until it's sent (M-712); work on internal contracts stays out unless "Include internal contracts" (M-410); the
// export says what it left out; the server stamp follows the same rule; axe.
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
const download = async (p, click) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); return fs.readFileSync(await d.path(), 'utf8').replace(/^\uFEFF/, ''); };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r52.example`; const pw = 'Books-R52-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Books Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/org/2', { id: 2, name: 'Books Co Shop', categories: ['Other'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/building/2', { id: 2, name: 'Our shop', orgId: 2, address: '1 Yard Rd', city: 'Burnaby' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/contracts/1002', { ...ct, id: 1002, orgId: 2, coOrgId: undefined, buildingIds: [2], ratesTemplate: false, defaultRolePersonIds: [], active: true, internal: true });
  const wt = demo.workOrders.find((w) => w.kind === 'WO');
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const wc = await (await post('/api/work-orders', { ...base, orgId: 1, buildingId: 1, contractId: 1001, customerRequest: 'No heat' })).json();
  const wi = await (await post('/api/work-orders', { ...base, orgId: 2, buildingId: 2, contractId: 1002, customerRequest: 'Shop boiler service' })).json();
  const today = ymd(new Date());
  const make = async (id, woId, steps, extra = {}) => { await put('/api/invoices/' + id, { id, woId, date: today, status: 'Draft', progress: false, lines: [{ kind: 'Labour', description: 'Service', amount: 100 * id }], ...extra });
    for (const s of steps) { const cur = (await boot()).invoices.find((i) => i.id === id); await put('/api/invoices/' + id, { ...cur, status: s }); } return (await boot()).invoices.find((i) => i.id === id).status; };
  const st = [await make(1, wc.id, ['Approved', 'Sent']), await make(2, wc.id, ['Approved']), await make(3, wi.id, ['Approved', 'Sent']),
    await make(4, wc.id, ['Approved'], { credit: true, creditFor: 1, lines: [{ kind: 'Labour', description: 'Goodwill', amount: -50 }] })];

  // 1 server stamp: an approved (unsent) invoice can't be stamped as in QuickBooks
  const early = await (await post('/api/qbo/exported', { ids: [2] })).json();
  console.log('1 statuses:', st.join('/'), '| server stamps approved-unsent:', early.stamped.length);

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);
  await p.goto(B + '/invoices'); await p.waitForTimeout(2500);
  { const qb = p.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await p.waitForTimeout(300); } }
  const region = p.getByRole('region', { name: 'QuickBooks Online export' });
  const btn = region.getByRole('button', { name: /^Export \d+ invoice/ });
  const leftOut = async () => ((await region.getByLabel('Left out of this export').count()) ? (await region.getByLabel('Left out of this export').innerText()).trim() : '-');
  const label1 = (await btn.innerText()).trim(); const note1 = await leftOut();
  const ax = (await axe(p)).join(',') || 'clean';
  console.log('2 export:', label1, '| note:', note1, '| axe:', ax);

  // 3 with internal contracts ticked: the internal one joins, the note drops it
  await region.getByLabel('Include internal contracts').check(); await p.waitForTimeout(300);
  const label2 = (await btn.innerText()).trim(); const note2 = await leftOut();
  await region.getByLabel('Include internal contracts').uncheck(); await p.waitForTimeout(300);
  console.log('3 with internal:', label2, '| note:', note2);

  // 4 the file: invoice 1 in, 2 (unsent) and 3 (internal) out, credit 4 as a credit memo; stamped; next export empty
  const files = [];
  p.on('download', async (d) => files.push(d.suggestedFilename()));
  const csv = await download(p, () => btn.click()); await p.waitForTimeout(2500);
  const inv = (await boot()).invoices;
  const stampedIds = inv.filter((i) => i.qboExportedAt).map((i) => i.id).sort();
  console.log('4 file:', /^1,/m.test(csv), /^2,/m.test(csv), /^3,/m.test(csv), '| files:', files.map((f) => f.replace(/-\d{4}.*$/, '').replace(/\.csv$/, '')).sort().join(','), '| stamped:', stampedIds.join(','), '| next:', (await btn.innerText()).trim(), '| note:', await leftOut());

  // 5 sending invoice 2 puts it in the next export
  { const cur = inv.find((i) => i.id === 2); await put('/api/invoices/2', { ...cur, status: 'Sent' }); }
  await p.goto(B + '/invoices'); await p.waitForTimeout(2500);
  { const qb = p.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await p.waitForTimeout(300); } }
  console.log('5 after sending #2:', (await btn.innerText()).trim(), '| note:', await leftOut());
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
