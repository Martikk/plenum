// Parity release R31: write buttons follow the "office records" permission, not the persona (M-685: an Accounting clerk
// on the coordinator role no longer sees office buttons the API refuses); stat-day call-out (M-203: a company stat holiday
// asks to confirm instead of blocking, personal time off still blocks); an unknown role status is refused; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const ymd = (d) => d.toLocaleDateString('en-CA');

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r31.example`; const pw = 'Stat-R31-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Stat Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body, tok = t) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });
  const post = (path, body, tok = t) => fetch(API + path, { method: 'POST', headers: H(tok), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/staff/51', { id: 51, kind: 'staff', name: 'Vera Vacation', initials: 'VV', group: 'Journeyman', skills: [] });
  await put('/api/records/staff/52', { id: 52, kind: 'staff', name: 'Cora Clerk', initials: 'CC', group: 'Office', skills: [] });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', manufacturer: 'Carrier', model: '48TC', serial: 'SN-4410', location: 'Roof' });
  const day = new Date(Date.now() + 3 * 864e5); if (day.getDay() === 0) day.setDate(day.getDate() + 1); if (day.getDay() === 6) day.setDate(day.getDate() + 2);
  const D = ymd(day);
  await put('/api/simple/timeoff/701', { id: 701, personId: 0, kind: 'Stat holiday', start: D, end: D, note: 'Founders Day' });
  await put('/api/simple/timeoff/702', { id: 702, personId: 51, kind: 'Vacation', start: D, end: D, status: 'Approved' });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: undefined, start: undefined, end: undefined, status: 'Holding', skill: undefined, skillRequired: false };
  const w = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'No heat', createdAt: new Date().toISOString(), })).json();
  const badRole = (await put('/api/work-orders/' + w.id, { ...w, roles: [{ ...w.roles[0], status: 'Unassigned' }] })).status;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 stat-day call-out: a personal vacation still blocks; the company stat holiday asks; cancel leaves it unscheduled, OK books it
  { await p.goto(B + '/dispatch'); await p.waitForTimeout(2500);
    const sched = async (name) => { const card = p.locator('aside .card').filter({ hasText: '#' + w.id }); await card.getByRole('button', { name: 'Schedule…' }).click();
      const form = p.getByRole('form', { name: new RegExp('Schedule #' + w.id) }); await form.getByLabel('Technician').selectOption({ label: name });
      await form.getByLabel('Date').fill(D); await form.getByLabel('Start').fill('09:00'); await form.getByLabel('Hours').fill('2');
      await form.getByRole('button', { name: 'Schedule', exact: true }).click(); await p.waitForTimeout(1500); };
    const dialogs = []; let accept = false; p.on('dialog', (d) => { dialogs.push(d.message()); accept ? d.accept() : d.dismiss(); });
    await sched('Vera Vacation'); const vac = await p.getByText(/Vera Vacation is off .*Vacation/).count();
    const asked0 = dialogs.length;
    await sched('Theo Tech'); const r0 = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    accept = true; await sched('Theo Tech'); await p.waitForTimeout(1500);
    const r1 = (await boot()).workOrders.find((x) => x.id === w.id).roles[0];
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('0 unknown role status refused', badRole === 403 || badRole === 400);
    console.log('1 stat day: vacation blocks', vac > 0, asked0 === 0, '| asked', dialogs.length === 2, /Founders Day: schedule Theo Tech as a stat-day call-out\?/.test(dialogs[0] ?? ''),
      '| cancel leaves it', !r0.personId, '| OK books', r1.personId === 50, (r1.start ?? '').length > 0, '| axe:', ax); }

  // 2 M-685: an Accounting clerk (coordinator role, no office records) sees no office write buttons; the owner does
  { const groups = [{ id: 'clerk', name: 'Accounting clerk', perms: ['invoices.edit', 'invoices.approve', 'invoices.credit', 'audit.view'] }];
    const ag = (await put('/api/access-groups', { accessGroups: groups })).status;
    const cEmail = `clerk+${stamp}@r31.example`; const tmp = 'Temp-Clerk-2026'; const cpw = 'Clerk-R31-2026';
    const u = await (await post('/api/users', { email: cEmail, password: tmp, personId: 52, role: 'coordinator' })).json();
    const g = (await put('/api/users/' + u.id, { groupId: 'clerk' })).status;
    const ct = await login(cEmail, tmp); const ch = (await post('/api/me/password', { current: tmp, next: cpw }, ct)).status;
    const ct2 = await login(cEmail, cpw);
    const apiProc = (await put('/api/simple/procedures/901', { id: 901, title: 'Gate', steps: [] }, ct2)).status;
    const look = async (pg) => { await pg.goto(B + '/equipment?id=1'); await pg.waitForTimeout(2200); const woBtn = await pg.getByRole('link', { name: 'Work order for this unit' }).count();
      await pg.goto(B + '/procedures'); await pg.waitForTimeout(2000); const proc = await pg.getByRole('button', { name: 'New procedure' }).count(); return [woBtn, proc]; };
    const own = await look(p);
    const c = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await signIn(c, cEmail, cpw);
    const clerk = await look(c); const ax = (await axe(c)).join(',') || 'clean';
    console.log('2 perms: setup', ag, g, ch, '| API refuses clerk', apiProc === 403, '| owner sees', own[0] > 0, own[1] > 0, '| clerk sees', clerk[0], clerk[1], '| axe:', ax); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
