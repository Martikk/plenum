// Multi-company: sign-up, isolation (UI and API), platform owner, trial end → read-only, seat limit.
// API must run with PLATFORM_ADMINS=owner@platform.example and an ordinary (non-superuser) database role.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const stamp = Date.now();
const NEW = { company: `Northline Mechanical ${stamp}`, name: 'Alex Owner', email: `alex+${stamp}@northline.example`, password: 'Northline-Pass-2026' };
const j = (r) => r.json();
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
(async () => {
  const b = await chromium.launch();
  // 1 sign-up through the UI
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/signup'); await p.waitForTimeout(1500);
  const inp = p.locator('form input'); await inp.nth(0).fill(NEW.company); await inp.nth(1).fill(NEW.name); await inp.nth(2).fill(NEW.email); await inp.nth(3).fill(NEW.password);
  await p.locator('form input[type=checkbox]').check(); await p.click('button:has-text("Create company account")'); await p.waitForTimeout(4000);
  console.log('1 signed up → Today:', await p.getByText(`Set up ${NEW.company}`).count() > 0, '| demo work visible:', await p.getByText('Lynn Creek Elementary').count());
  await p.screenshot({ path: D + '/new-company.png', fullPage: true });
  // 2 new company adds a customer
  await p.goto(B + '/orgs'); await p.waitForTimeout(2000); await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.locator('main input.field').nth(0).fill('Acme Strata (Northline client)');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(3000);
  const nl = await j(await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email: NEW.email, password: NEW.password }) }));
  const nlBoot = await j(await api('/api/bootstrap', nl.token));
  console.log('2 Northline sees its own customer only:', nlBoot.orgs.map((o) => o.name).join(', '), '| WOs:', nlBoot.workOrders.length);
  // 3 demo company cannot see it, and vice versa
  const demo = await j(await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email: 'manager@plenum.demo', password: 'plenum-demo' }) }));
  const demoBoot = await j(await api('/api/bootstrap', demo.token));
  console.log('3 demo sees Northline customer:', demoBoot.orgs.some((o) => o.name.includes('Northline client')), '| demo orgs:', demoBoot.orgs.length);
  // 4 direct attempts across companies
  const g = await api('/api/work-orders/43018', nl.token); const arch = await j(await api('/api/archive?id=43018', nl.token)); const srch = await j(await api('/api/archive?q=Lynn', nl.token));
  const users = await j(await api('/api/users', nl.token));
  console.log('4 Northline GET demo WO:', g.status, '| archive by id:', arch.workOrders.length, '| text search:', srch.workOrders.length, '| user list:', users.map((u) => u.email).join(', '));
  // 5 platform owner
  let owner = await j(await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email: 'owner@platform.example', password: 'Owner-Platform-2026' }) }));
  if (!owner.token) owner = await j(await api('/api/signup', null, { method: 'POST', body: JSON.stringify({ company: 'Plenum Platform', name: 'Platform Owner', email: 'owner@platform.example', password: 'Owner-Platform-2026' }) }));
  const tenants = await j(await api('/api/platform/tenants', owner.token));
  const t = tenants.find((x) => x.name === NEW.company);
  console.log('5 platform sees companies:', tenants.length, '| Northline plan/status:', t.plan, t.status, '| staff:', t.staff);
  const nope = await api('/api/platform/tenants', nl.token); console.log('6 normal admin blocked from platform:', nope.status);
  // 7 trial ends → read-only
  await api(`/api/platform/tenants/${t.id}`, owner.token, { method: 'PUT', body: JSON.stringify({ trialEnds: '2020-01-01T00:00:00Z' }) });
  const w = await api('/api/records/org/50', nl.token, { method: 'PUT', body: JSON.stringify({ id: 50, name: 'After trial', category: 'Customer' }) });
  const r = await api('/api/bootstrap', nl.token);
  console.log('7 write after trial:', w.status, (await w.json()).error, '| read still works:', r.status);
  await p.reload(); await p.waitForTimeout(3000); console.log('8 read-only banner:', await p.getByRole('alert').first().innerText().catch(() => 'none'));
  await p.screenshot({ path: D + '/read-only.png' });
  // 9 activate plan with seat limit and hit it
  await api(`/api/platform/tenants/${t.id}`, owner.token, { method: 'PUT', body: JSON.stringify({ plan: 'starter', status: 'active', seats: 1 }) });
  await api('/api/records/staff/2', nl.token, { method: 'PUT', body: JSON.stringify({ id: 2, name: 'Second Tech', group: 'Journeyman' }) });
  const seat = await api('/api/users', nl.token, { method: 'POST', body: JSON.stringify({ email: `tech+${stamp}@northline.example`, password: 'Temp-Pass-12345', personId: 2, role: 'tech' }) });
  console.log('9 seat limit:', seat.status, (await seat.json()).error);
  await b.close();
})();
