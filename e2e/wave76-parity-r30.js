// Parity release R30: invoice from actuals (M-506); invoice-lines export with date range and contract/BU/progress/PO/qty
// columns (M-716); contracts CSV with customer and BU codes (M-714); quote print with type/urgency/caller and a units table
// (M-606); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r30.example`; const pw = 'Bill-R30-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Bill Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'], accountCode: 'HARB01' });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-4410', location: 'Roof' });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const today = new Date().toISOString().slice(0, 10);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' };
  const mk = async (extra = {}) => (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Job', createdAt: new Date().toISOString(), billType: 'Billable', po: 'PO-77', ...extra })).json();
  const w1 = await mk({ time: [{ id: 1, personId: 50, date: today, hours: 2.5, type: 'Regular' }, { id: 2, personId: 50, date: today, hours: 1, type: 'OT 1.5' }], materials: [{ id: 1, item: 'Contactor 40A', qty: 3, unitCost: 33.33, type: 'Material' }] });
  await put('/api/invoices/1', { id: 1, woId: w1.id, date: today, status: 'Sent', progress: true, lines: [{ kind: 'Progress', description: 'Deposit', amount: 100 }] });
  const w2 = await mk(); await put('/api/invoices/2', { id: 2, woId: w2.id, date: '2025-01-15', status: 'Sent', progress: false, lines: [{ kind: 'Labour', description: 'Old job', amount: 50 }] });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 Invoice from actuals
  { await p.goto(B + '/work-orders/view?id=' + w1.id); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: /^Invoices/ }).first().click(); await p.waitForTimeout(800);
    const ax = (await axe(p)).join(',') || 'clean';
    await p.getByRole('button', { name: 'Invoice from actuals' }).click(); await p.waitForTimeout(3500);
    const url = p.url(); const inv = (await boot()).invoices.filter((i) => i.woId === w1.id).sort((a, z) => z.id - a.id)[0];
    const lab = inv.lines.filter((l) => l.kind === 'Labour'); const parts = inv.lines.find((l) => l.kind === 'Parts'); const less = inv.lines.find((l) => l.kind === 'Less previous billing');
    console.log('1 actuals invoice: saved', inv.id === 3, '| opened', /invoices\?open=3/.test(url), '| labour lines', lab.length, lab.every((l) => Math.abs(l.qty * l.rate - l.amount) < 0.006), '| OT line', lab.some((l) => /OT 1\.5/.test(l.description) && l.qty === 1),
      '| parts', parts?.qty, parts && Math.abs(parts.qty * parts.rate - parts.amount) < 0.006, '| less billed', less?.amount, '| axe:', ax); }

  // 2 Invoice lines export: date range and new columns
  { const dls = []; p.on('download', (d) => dls.push(d));
    await p.goto(B + '/invoices'); await p.waitForTimeout(2500);
    await p.getByLabel('Lines from').fill(today); await p.getByRole('button', { name: /Lines with GL codes/ }).click(); await p.waitForTimeout(1500);
    const csv = fs.readFileSync(await dls[0].path(), 'utf8').replace(/^﻿/, ''); const rows = csv.trim().split(/\r?\n/);
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('2 GL export: header', rows[0], '| rows', rows.length - 1, '| row', /^1,.*,1,100\.00,\d+,1001,.*,Yes,PO-77,105\.00$/.test(rows[1] ?? ''), '| axe:', ax);

  // 3 Contracts CSV
    dls.length = 0; await p.goto(B + '/contracts'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: 'CSV', exact: true }).click(); await p.waitForTimeout(1500);
    const cc = fs.readFileSync(await dls[0].path(), 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/);
    console.log('3 contracts CSV: codes in header', /Customer code,BU code,Business unit,Description$/.test(cc[0]), '| customer code', cc.slice(1).some((r) => r.includes('HARB01'))); }

  // 4 Quote print
  { const q = await mk({ kind: 'QO', quoteStatus: 'Draft', roles: [], equipmentIds: [1], urgency: 'High', caller: 'Pat Manager', customerRequest: 'Replace RTU-1 compressor' });
    await p.goto(B + `/print?doc=quote&id=${q.id}`); await p.waitForTimeout(2500);
    const det = await p.getByLabel('Quote details').innerText(); const eq = await p.getByRole('table', { name: 'Equipment on this quote' }).innerText();
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('4 quote print: urgency', /High/.test(det), '| caller', /Pat Manager/.test(det), '| type code', /QO/.test(det), '| units', /Carrier/.test(eq) && /48TC/.test(eq) && /SN-4410/.test(eq), '| axe:', ax); }
  await b.close();
})();
