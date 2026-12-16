// Parity release R34: maintenance runs per business unit with a run list and undo (M-452); "Save PDF to files" on an
// invoice (M-499); productivity in the time-entry report (M-564: actual, billable, OT hours and billable ÷ actual); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r34.example`; const pw = 'Runs-R34-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Runs Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  { const st = (await boot()).settings; await put('/api/settings', { ...st, businessUnits: ['North', 'South'] }); }
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/building/2', { id: 2, name: 'Ridge Court', orgId: 1, address: '4 Ridge Rd', city: 'Burnaby' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true, businessUnit: 'North' });
  await put('/api/contracts/1002', { ...ct, id: 1002, orgId: 1, coOrgId: undefined, buildingIds: [2], ratesTemplate: false, defaultRolePersonIds: [], active: true, businessUnit: 'South' });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const month = new Date().getMonth() + 1; const ym = new Date().toISOString().slice(0, 7);
  const pt = demo.profiles[0]; const { _v: pv, ...prof } = pt; void pv;
  for (const [id, cid, bid] of [[701, 1001, 1], [702, 1002, 2]]) { const r = await put('/api/profiles/' + id, { ...prof, id, name: 'PM ' + id, contractId: cid, buildingId: bid, months: [month], generated: [], active: true, techIds: [50], techHours: undefined, equipmentIds: [], procedureId: undefined, invoiceOnly: false, price: undefined, po: undefined }); if (r.status >= 300) console.log('profile', id, r.status, await r.text()); }
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await signIn(p, email, pw);

  // 1 Maintenance runs: generate per BU, list, undo untouched, keep started
  { await p.goto(B + '/maintenance'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByLabel('Business unit').selectOption('North'); await p.waitForTimeout(300);
    const north = await p.getByRole('button', { name: /^Generate 1 work order$/ }).count();
    await p.getByRole('button', { name: /^Generate 1 work order$/ }).click(); await p.waitForTimeout(2500);
    await p.getByLabel('Business unit').selectOption('South'); await p.getByRole('button', { name: /^Generate 1 work order$/ }).click(); await p.waitForTimeout(3000);
    const runs = p.getByRole('region', { name: 'Maintenance runs' });
    const rows = await runs.locator('tbody tr').allInnerTexts();
    const ax = (await axe(p)).join(',') || 'clean';
    let d = await boot();
    const wN = d.workOrders.find((w) => w.pmPeriod === ym && w.contractId === 1001); const wS = d.workOrders.find((w) => w.pmPeriod === ym && w.contractId === 1002);
    await put('/api/work-orders/' + wN.id, { ...wN, time: [{ id: 1, personId: 50, date: new Date().toLocaleDateString('en-CA'), hours: 1, type: 'Regular' }] });
    await p.reload(); await p.waitForTimeout(3000);
    await runs.locator('tbody tr').filter({ hasText: 'South' }).getByRole('button', { name: 'Undo run' }).click(); await p.waitForTimeout(2500);
    const msgS = await runs.getByRole('status').innerText();
    await runs.locator('tbody tr').filter({ hasText: 'North' }).getByRole('button', { name: 'Undo run' }).click(); await p.waitForTimeout(2500);
    const msgN = await runs.getByRole('status').innerText();
    d = await boot();
    console.log('1 runs: BU filter', north === 1, '| rows', rows.length, rows.some((r) => r.includes('North')), rows.some((r) => r.includes('South')),
      '| undo South', /^Voided 1 /.test(msgS), !d.workOrders.some((w) => w.id === wS.id), (d.profiles.find((x) => x.id === 702).generated ?? []).length === 0,
      '| North kept', /Voided 0 .*kept 1/.test(msgN), d.workOrders.some((w) => w.id === wN.id), d.profiles.find((x) => x.id === 701).generated.includes(ym), '| axe:', ax); }

  // 2 Save the invoice PDF to the invoice's files
  { const w = (await boot()).workOrders.find((x) => x.contractId === 1001);
    await put('/api/invoices/1', { id: 1, woId: w.id, date: new Date().toLocaleDateString('en-CA'), status: 'Draft', progress: false, lines: [{ kind: 'Labour', description: 'Service', amount: 120 }] });
    await p.goto(B + '/invoices?open=1'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: 'Save PDF to files' }).first().click(); await p.waitForTimeout(4000);
    const st = await p.getByRole('status').filter({ hasText: /^Saved / }).first().innerText().catch(() => '');
    const files = (await (await fetch(API + '/api/record/invoice/1/attachments', { headers: H(t) })).json()).files;
    const shown = await p.getByRole('list', { name: 'Files' }).getByText(/\.pdf$/).count();
    const pdf = await (await fetch(API + '/api/files/' + files[0]?.id, { headers: H(t) })).arrayBuffer().catch(() => new ArrayBuffer(0));
    console.log('2 stored PDF:', /\.pdf$/.test(st), '| files', files.length, files[0]?.mime, '| listed', shown > 0, '| pdf bytes', pdf.byteLength > 1000 || 'n/a', '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 Time report by worker: actual / billable / OT hours and productivity
  { const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length); const day = new Date().toLocaleDateString('en-CA');
    const mk = async (extra) => (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [{ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' }], history: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Job', createdAt: new Date().toISOString(), ...extra })).json();
    await mk({ billType: 'Billable', time: [{ id: 1, personId: 50, date: day, hours: 3, type: 'Regular' }, { id: 2, personId: 50, date: day, hours: 1, type: 'OT 1.5' }] });
    await mk({ billType: 'Non-Billable Warranty', time: [{ id: 1, personId: 50, date: day, hours: 2, type: 'Regular' }] });
    await p.goto(B + `/search?e=time&f.est=actual&f.woIds=&g=worker`); await p.waitForTimeout(3000);
    const head = await p.locator('table thead').first().innerText(); const row = await p.locator('table tbody tr').filter({ hasText: 'Theo Tech' }).first().innerText();
    console.log('3 productivity: header', /Actual h\s+Billable h\s+OT h\s+Productivity/.test(head.replace(/\n/g, ' ')), '| row', row.replace(/\s+/g, ' '), '| axe:', (await axe(p)).join(',') || 'clean'); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
