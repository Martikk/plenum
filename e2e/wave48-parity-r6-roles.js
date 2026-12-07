// Parity release R6 (roles): GPP's 17 security groups mapped to Plenum roles and access groups, added in one click;
// access groups saved with "Manage users" (was a 403 without "Change settings"); time-off approval and issue management
// as their own permissions; a scripted check that every listed UI action is shown exactly when the API allows it; a
// Contractor (own work orders only) sees and reaches only the jobs they are on (T-21); axe.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const put = (path, body, t) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
async function signin(b, email, opts = { viewport: { width: 1440, height: 900 } }) {
  const p = await (await b.newContext(opts)).newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const mgr = await login('manager@plenum.demo');
  const boot = async (t = mgr) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const users = await (await fetch(API + '/api/users', { headers: H(mgr) })).json();
  const uid = (email) => users.find((u) => u.email === email).id;
  const setGroup = (email, groupId) => put('/api/users/' + uid(email), { groupId }, mgr);

  // 1 Settings › Access groups: the GPP mapping, "Add the GPP groups", saved
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/settings'); await m.waitForTimeout(2500);
  await m.getByText('GamePlanPro security groups → Plenum').click();
  const rows = await m.getByRole('table', { name: 'GamePlanPro group mapping' }).locator('tbody tr').count();
  await m.getByRole('button', { name: /^Add the \d+ GPP groups$/ }).click();
  await m.getByRole('button', { name: 'Save groups' }).click(); await m.waitForTimeout(2500);
  const groups = (await boot()).settings.accessGroups;
  console.log('1 GPP groups:', rows, '| saved:', groups.map((g) => g.name).join(', '), '| contractor own work only:', groups.find((g) => g.name === 'Contractor')?.ownWorkOnly, '| axe:', (await axe(m)).join(',') || 'clean');

  // 2 a user administrator without "Change settings" can save access groups (was 403), and still can't change settings
  const all = [...groups, { id: 'user-admin', name: 'User admin', perms: ['users.manage', 'schedule.others'] }, { id: 'scheduler', name: 'Scheduler', perms: ['schedule.others', 'schedule.self', 'timeoff.approve'] },
    { id: 'office-no-leave', name: 'Office without time off', perms: ['invoices.edit', 'quotes.send', 'schedule.others', 'schedule.self', 'issues.manage', 'office.records', 'pricebook.edit'] }];
  await put('/api/access-groups', { accessGroups: all }, mgr);
  await setGroup('dispatch@plenum.demo', 'user-admin');
  const ua = await login('dispatch@plenum.demo');
  const viaGroups = await put('/api/access-groups', { accessGroups: all }, ua);
  const viaSettings = await put('/api/settings', { ...(await boot()).settings, accessGroups: [] }, ua);
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/settings'); await d.waitForTimeout(2500);
  await d.getByLabel('Scheduler: Approve or reject time off').uncheck(); await d.getByRole('button', { name: 'Save groups' }).click(); await d.waitForTimeout(2000);
  const sched = (await boot()).settings.accessGroups.find((g) => g.id === 'scheduler');
  await put('/api/access-groups', { accessGroups: all }, mgr);
  console.log('2 user admin:', viaGroups.status, '| settings:', viaSettings.status, '| UI save:', !sched.perms.includes('timeoff.approve'), '| groups intact:', (await boot()).settings.accessGroups.length === all.length);

  // 3 scripted check: each listed action is on screen exactly when the API lets this login do it
  const tech = (await boot()).people.find((p) => p.id === 1);
  const gates = [
    { what: 'approve time off', page: '/dispatch', ui: (p) => p.getByRole('button', { name: /^Time off/ }).count(),
      api: async (t) => { const id = 9800 + Math.floor(Math.random() * 99); await put('/api/simple/timeoff/' + id, { id, personId: 1, kind: 'Vacation', start: '2027-02-01', end: '2027-02-02', status: 'Requested' }, await login('tech@plenum.demo')); return (await put('/api/simple/timeoff/' + id, { id, personId: 1, kind: 'Vacation', start: '2027-02-01', end: '2027-02-02', status: 'Approved' }, t)).status; } },
    { what: 'write knowledge articles', page: '/knowledge', ui: (p) => p.getByRole('link', { name: 'New article' }).count(),
      api: async (t) => (await put('/api/simple/articles/9901', { id: 9901, title: 'Gate check', body: 'x', tags: [] }, t)).status },
    { what: 'add organizations', page: '/orgs', ui: (p) => p.getByRole('button', { name: 'Add', exact: true }).count(),
      api: async (t) => (await put('/api/records/org/9902', { id: 9902, name: 'Gate check org', category: 'Customer' }, t)).status },
    { what: 'edit maintenance profiles', page: '/maintenance', ui: (p) => p.getByRole('button', { name: 'New profile' }).count(),
      api: async (t) => (await put('/api/profiles/701', (await boot()).profiles.find((x) => x.id === 701), t)).status },
    { what: 'post notices', page: '/', ui: (p) => p.getByPlaceholder(/Notice for everyone/).or(p.getByRole('button', { name: /notice/i })).count(),
      api: async (t) => (await put('/api/simple/notices/9903', { id: 9903, text: 'Gate check', at: new Date().toISOString() }, t)).status },
  ];
  const mismatches = []; const matrix = [];
  for (const g of ['scheduler', 'office-no-leave']) {
    await setGroup('dispatch@plenum.demo', g);
    const t = await login('dispatch@plenum.demo'); const p = await signin(b, 'dispatch@plenum.demo');
    for (const x of gates) {
      await p.goto(B + x.page); await p.waitForTimeout(1800);
      const shown = (await x.ui(p)) > 0; const status = await x.api(t); const allowed = status < 400;
      matrix.push(`${g}/${x.what}:${shown ? 'shown' : 'hidden'}`);
      if (shown !== allowed) mismatches.push(`${g}: ${x.what} UI ${shown ? 'shown' : 'hidden'} but API ${status}`);
    }
  }
  console.log('3 gates:', matrix.join(' '), '| mismatches:', mismatches.join('; ') || 'none');

  // 4 contractor: Tech login in the Contractor group sees only jobs they are on and reaches nothing else
  await setGroup('dispatch@plenum.demo', null);
  await setGroup('tech@plenum.demo', groups.find((g) => g.name === 'Contractor').id);
  const ct = await login('tech@plenum.demo'); const cb = await boot(ct); const full = await boot();
  const notMine = full.workOrders.find((w) => w.kind === 'WO' && !w.roles.some((r) => r.personId === tech.id));
  const mine = cb.workOrders[0];
  const get = async (path) => (await fetch(API + path, { headers: H(ct) })).status;
  console.log('4 contractor data:', cb.workOrders.length > 0 && cb.workOrders.every((w) => w.roles.some((r) => r.personId === tech.id)), cb.workOrders.length < full.workOrders.filter((w) => !w.closed || true).length,
    '| invoices:', cb.invoices.length, '| profiles:', cb.profiles.length, '| contract rates hidden:', cb.contracts.every((c) => c.rates.journeyman === 0), '| buildings only theirs:', cb.buildings.every((x) => cb.workOrders.some((w) => w.buildingId === x.id)));
  const create = await fetch(API + '/api/work-orders', { method: 'POST', headers: H(ct), body: JSON.stringify({ ...mine, id: undefined }) });
  console.log('5 contractor reach:', 'own WO', await get('/api/work-orders/' + mine.id), '| other WO', await get('/api/work-orders/' + notMine.id), '| other files', await get(`/api/work-orders/${notMine.id}/files`),
    '| create', create.status, '| reports', await get('/api/reports?from=2026-01-01&to=2026-12-31'), '| users', await get('/api/users'), '| archive other', (await (await fetch(API + '/api/archive?id=' + notMine.id, { headers: H(ct) })).json()).workOrders.length);
  const c = await signin(b, 'tech@plenum.demo', { ...devices['iPhone 13'] });
  await c.goto(B + '/my'); await c.waitForTimeout(2500);
  const shownIds = ((await c.locator('main').innerText()).match(/#(\d{5})/g) ?? []).map((x) => Number(x.slice(1)));
  const jobs = shownIds.length > 0 && shownIds.every((id) => cb.workOrders.some((w) => w.id === id));
  await c.goto(B + '/work-orders/view?id=' + notMine.id); await c.waitForTimeout(2500);
  console.log('6 contractor app: only own jobs:', jobs, '| other job page shows it:', await c.getByText(notMine.customerRequest, { exact: false }).count() > 0, '| axe:', (await axe(c)).join(',') || 'clean');

  await b.close();
})();
