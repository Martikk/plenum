// Parity release R32: a PO per invoice (M-489: own PO, falls back to the work order's, on print and in search);
// Part ID / description filter on the inventory exports (M-536); only a task's creator (or a user administrator)
// deletes it (M-629); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r32.example`; const pw = 'Po-R32-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Po Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST'); const del = req('DELETE');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/staff/52', { id: 52, kind: 'staff', name: 'Cody Coord', initials: 'CC', group: 'Office', skills: [] });
  const today = new Date().toLocaleDateString('en-CA');
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' };
  const w = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Job', createdAt: new Date().toISOString(), po: 'PO-WO-1',
    materials: [{ id: 1, item: 'Contactor 40A', qty: 1, unitCost: 30, type: 'Material', status: 'Ordered', orderedAt: today }, { id: 2, item: 'Capacitor 45/5', qty: 2, unitCost: 12, type: 'Material', status: 'Ordered', orderedAt: today }] })).json();
  await put('/api/invoices/1', { id: 1, woId: w.id, date: today, status: 'Draft', progress: true, lines: [{ kind: 'Progress', description: 'Deposit', amount: 100 }] });
  const tooLong = (await put('/api/invoices/1', { id: 1, woId: w.id, date: today, status: 'Draft', progress: true, po: 'x'.repeat(61), lines: [{ kind: 'Progress', description: 'Deposit', amount: 100 }] })).status;
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 PO per invoice: typed on the invoice, printed instead of the work order's, found by the invoice PO search
  { await p.goto(B + '/invoices?open=1'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    const f = p.getByLabel('Invoice PO #').first(); const ph = await f.getAttribute('placeholder');
    await f.fill('PO-INV-7'); await p.waitForTimeout(2500);
    const saved = (await boot()).invoices.find((i) => i.id === 1)?.po;
    const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/print?doc=invoice&id=1'); await p.waitForTimeout(2500);
    const body = await p.locator('body').innerText();
    await p.goto(B + '/search?e=invoice&f.po=PO-INV-7'); await p.waitForTimeout(2500);
    const found = await p.getByRole('link', { name: '1', exact: true }).count();
    console.log('1 invoice PO: placeholder shows WO PO', /PO-WO-1/.test(ph ?? ''), '| saved', saved, '| print', body.includes('PO-INV-7'), !body.includes('PO-WO-1'), '| search', found > 0, '| too long refused', tooLong === 400 || tooLong === 403, '| axe:', ax); }

  // 2 Exports: Part ID filter
  { await p.goto(B + '/exports'); await p.waitForTimeout(2500);
    await p.getByLabel('From').fill(today); await p.getByLabel('To', { exact: true }).fill(today);
    const all = await p.getByRole('status').innerText();
    await p.getByLabel('Part ID or description').fill(w.id + '-2'); await p.waitForTimeout(500); const one = await p.getByRole('status').innerText();
    await p.getByLabel('Part ID or description').fill('contactor'); await p.waitForTimeout(500); const word = await p.getByRole('status').innerText();
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('2 part filter:', /^2 lines/.test(all), /^1 line · Ext cost \$24\.00/.test(one), /^1 line · Ext cost \$30\.00/.test(word), '| axe:', ax); }

  // 3 Tasks: only the creator (or a user administrator) deletes
  { const cEmail = `coord+${stamp}@r32.example`; const tmp = 'Temp-Coord-2026'; const cpw = 'Coord-R32-2026';
    await post('/api/users', { email: cEmail, password: tmp, personId: 52, role: 'coordinator' });
    await post('/api/me/password', { current: tmp, next: cpw }, await login(cEmail, tmp)); const ct = await login(cEmail, cpw);
    const task = (id, tok) => put('/api/simple/tasks/' + id, { id, text: 'Task ' + id, assigneeId: 50, done: false, woId: w.id, createdBy: 'someone', createdAt: new Date().toISOString(), createdById: 999 }, tok);
    await task(801, t); await task(802, ct); await task(803, ct);
    const tasks = (await boot()).tasks; const owner = tasks.find((x) => x.id === 801); const mine = tasks.find((x) => x.id === 802);
    const forged = mine.createdById === 52 && owner.createdById !== 999;
    const tick = (await put('/api/simple/tasks/801', { ...owner, done: true }, ct)).status;
    const coordDelOwner = (await del('/api/simple/tasks/801', null, ct)).status;
    const coordDelOwn = (await del('/api/simple/tasks/802', null, ct)).status;
    const ownerDelCoord = (await del('/api/simple/tasks/803', null, t)).status;
    await put('/api/simple/tasks/801', { ...owner, done: false });
    const c = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await signIn(c, cEmail, cpw);
    await put('/api/simple/tasks/804', { id: 804, text: 'Task 804', assigneeId: 50, done: false, woId: w.id, createdBy: 'x', createdAt: new Date().toISOString() }, ct);
    await c.goto(B + '/work-orders/view?id=' + w.id); await c.waitForTimeout(3000); await layout(c, 'Modern');
    const row = (n) => c.locator('li').filter({ hasText: 'Task ' + n });
    const btns = [await row(801).getByRole('button', { name: 'Delete task' }).count(), await row(804).getByRole('button', { name: 'Delete task' }).count()];
    const ax = (await axe(c)).join(',') || 'clean';
    console.log('3 tasks: creator stamped', forged, '| others can tick', tick, '| coord deletes owner\'s', coordDelOwner, '| own', coordDelOwn, '| admin deletes any', ownerDelCoord, '| UI delete owner\'s/own', btns.join('/'), '| axe:', ax); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
