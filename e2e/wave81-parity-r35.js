// Parity release R35: dispatch asks before double-booking a tech (M-205); overdue date confirmations filter (M-212);
// supplier-bill reconciliation filter on work orders (M-070); time-entry ID column (M-568); Help role-status legend and
// build stamp (M-041, M-682); "My person record" in the person menu (M-005); city suggestions (M-656); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const ymd = (d) => d.toLocaleDateString('en-CA');
const at = (D, hm) => new Date(`${D}T${hm}:00`).toISOString();

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r35.example`; const pw = 'Book-R35-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Book Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Gibsons Landing' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const day = new Date(Date.now() + 5 * 864e5); if (day.getDay() === 0) day.setDate(day.getDate() + 1); if (day.getDay() === 6) day.setDate(day.getDate() + 2);
  const D = ymd(day);
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const role = (o) => ({ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: undefined, start: undefined, end: undefined, status: 'Holding', skill: undefined, skillRequired: false, confirmRequestedAt: undefined, confirmedAt: undefined, ...o });
  const mk = async (o) => (await post('/api/work-orders', { ...base, ...o })).json();
  const booked = await mk({ customerRequest: 'Boiler service', roles: [role({ personId: 50, status: 'Assigned', start: at(D, '09:00'), end: at(D, '12:00') })] });
  const w = await mk({ customerRequest: 'No heat', roles: [role({})] });
  // confirmations: one asked 2 days ago (late), one asked now for a visit in 5 days (not late), one confirmed
  const ago = new Date(Date.now() - 2 * 864e5).toISOString(); const now = new Date().toISOString();
  await mk({ customerRequest: 'Late confirm', roles: [role({ personId: 50, status: 'Assigned', start: at(D, '14:00'), end: at(D, '15:00'), confirmRequestedAt: ago })] });
  await mk({ customerRequest: 'Fresh confirm', roles: [role({ personId: 50, status: 'Assigned', start: at(D, '15:00'), end: at(D, '16:00'), confirmRequestedAt: now })] });
  await mk({ customerRequest: 'Done confirm', roles: [role({ personId: 50, status: 'Assigned', start: at(D, '16:00'), end: at(D, '17:00'), confirmRequestedAt: ago, confirmedAt: now })] });
  // reconciliation: one WO with a reconciled and an unreconciled bought part, one with only a truck part
  const m0 = { id: 1, date: D, partId: 'FLT-20', description: 'Filter 20x20', qty: 2, unitCost: 8, unitPrice: 14, status: 'Office Received', personId: 50 };
  const some = await mk({ customerRequest: 'Parts some', materials: [{ ...m0, reconciledAt: now }, { ...m0, id: 2 }] });
  await mk({ customerRequest: 'Parts truck', materials: [{ ...m0, status: 'Taken from Truck' }] });
  const tw = await mk({ customerRequest: 'Timed', time: [{ id: 1, personId: 50, date: D, hours: 2, type: 'Regular' }] });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const count = async (u) => { await p.goto(B + u); await p.waitForTimeout(2200); return (await p.locator('span:has-text("result")').first().innerText()).trim(); };

  // 1 M-205: booking Theo over his 09:00–12:00 job asks; Cancel leaves the role open, OK double-books
  { await p.goto(B + '/dispatch'); await p.waitForTimeout(2500);
    const sched = async () => { const card = p.locator('aside .card').filter({ hasText: '#' + w.id }); await card.getByRole('button', { name: 'Schedule…' }).click();
      const form = p.getByRole('form', { name: new RegExp('Schedule #' + w.id) }); await form.getByLabel('Technician').selectOption({ label: 'Theo Tech' });
      await form.getByLabel('Date').fill(D); await form.getByLabel('Start').fill('10:00'); await form.getByLabel('Hours').fill('1');
      await form.getByRole('button', { name: 'Schedule', exact: true }).click(); await p.waitForTimeout(1500); };
    const dialogs = []; let accept = false; p.on('dialog', (d) => { dialogs.push(d.message()); accept ? d.accept() : d.dismiss(); });
    await sched(); const r0 = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    accept = true; await sched(); await p.waitForTimeout(1500);
    const r1 = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('1 double-book: asked', dialogs.length === 2, new RegExp(`Theo Tech is already booked on #${booked.id} 09:00–12:00\\. Double-book anyway\\?`).test(dialogs[0] ?? ''),
      '| cancel leaves it', !r0.personId, '| OK books', r1.personId === 50, (r1.start ?? '').length > 0, '| axe:', ax); }

  // 2 M-212: overdue confirmations
  { const late = await count('/search?e=role&f.confirm=late'); const req = await count('/search?e=role&f.confirm=requested'); const conf = await count('/search?e=role&f.confirm=confirmed');
    console.log('2 confirmations: late', late, '| requested', req, '| confirmed', conf, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 M-070 + M-568: reconciliation filter; time-entry ID column
  { const s = await count('/search?e=wo&f.reconciled=some'); const sRow = await p.locator('tbody tr').first().innerText().catch(() => '');
    const np = await count('/search?e=wo&f.reconciled=noparts'); const all = await count('/search?e=wo&f.reconciled=all');
    await p.goto(B + `/search?e=time&cols=id,hours`); await p.waitForTimeout(2200);
    const head = (await p.locator('thead tr').first().innerText()).replace(/\s+/g, ' '); const row = (await p.locator('tbody tr').first().innerText()).replace(/\s+/g, ' ');
    console.log('3 reconciled: some', s, sRow.includes(String(some.id)), '| no bought parts', np, '| all', all, '| time ID column', /\bID\b/.test(head), row.startsWith('1 ') || row.includes(' 1 '), '| axe:', (await axe(p)).join(',') || 'clean'); void tw; }

  // 4 M-041 + M-682: Help legend and build stamp
  { await p.goto(B + '/help'); await p.waitForTimeout(2000);
    const sec = p.locator('section', { has: p.getByRole('heading', { name: 'Role statuses' }) });
    const txt = await sec.innerText().catch(() => '');
    const names = ['Holding', 'Posted', 'Assigned', 'Declined', 'Responding', 'Incomplete', 'Complete'].filter((n) => txt.includes(n)).length;
    console.log('4 help: role statuses', names, '| build stamp', await p.getByText(/^Drevark build \S+/).count() > 0, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 5 M-005: My person record
  { await p.goto(B + '/'); await p.waitForTimeout(2000);
    await p.getByRole('button', { name: /Olive Owner/ }).first().click(); await p.getByRole('link', { name: 'My person record' }).click(); await p.waitForTimeout(2000);
    const me = (await boot()).people.find((x) => x.name === 'Olive Owner');
    console.log('5 my record: url', p.url().endsWith('/people?id=' + me?.id), '| shows name', await p.getByText('Olive Owner').count() > 0, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 6 M-656: city suggestions on the building card
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2200);
    const edit = p.getByRole('button', { name: /^Edit/ }).first(); if (await edit.count()) { await edit.click(); await p.waitForTimeout(600); }
    const list = await p.locator('input[list="plenum-cities"]').count();
    const opts = await p.locator('datalist#plenum-cities option').evaluateAll((os) => os.map((o) => o.value));
    console.log('6 cities: inputs', list > 0, '| BC', opts.includes('Burnaby') && opts.includes('North Vancouver'), '| existing city', opts.includes('Gibsons Landing'), '| unique', new Set(opts.map((o) => o.toLowerCase())).size === opts.length, '| axe:', (await axe(p)).join(',') || 'clean'); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
