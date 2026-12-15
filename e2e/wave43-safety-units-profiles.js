// Parity release R2: lone-worker safety alerts from the server (settings, validation, preview), Day Done refused while
// Responding (server 409 + My jobs message), "off site and safe" unticked by default, role alerts on WO roles (T-8);
// add an existing or new unit to a work order and remove it (T-9); maintenance profile units, second tech with hours,
// PO, filter instructions, carried into generated PM work orders, server checks (T-10); axe.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
async function signin(b, email, opts = { viewport: { width: 1440, height: 900 } }) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const boot = async (t = tok) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const m = await signin(b, 'manager@plenum.demo');

  // 1 settings: switch on, bad email blocks Save, saved values reach the server
  await m.goto(B + '/settings'); await m.waitForTimeout(1800);
  const sec = m.getByRole('region', { name: 'Lone-worker safety alerts' });
  await sec.getByLabel('Send safety alerts').check();
  await sec.getByLabel('Also email (on-call, safety lead)').fill('oncall@example.com, nope');
  const blocked = await sec.getByRole('button', { name: 'Save', exact: true }).isDisabled();
  await sec.getByLabel('Also email (on-call, safety lead)').fill('oncall@example.com');
  await sec.getByRole('button', { name: 'Save', exact: true }).click(); await m.waitForTimeout(2000);
  const st = (await boot()).settings;
  console.log('1 settings:', blocked, JSON.stringify(st.safetyAlerts), '| axe:', (await axe(m)).join(',') || 'clean');
  const bad = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...st, safetyAlerts: { enabled: true, dayEndHour: 5 } }) });
  console.log('2 bad hour:', bad.status);

  // 3 a tech on site for 6 h with no update → alert to the tech and the on-call list (preview, nothing already sent)
  let w = (await boot()).workOrders.find((x) => x.id === 43018);
  const old = new Date(Date.now() - 6 * 36e5).toISOString();
  w.roles = w.roles.map((r) => (r.personId === 1 ? { ...r, status: 'Responding', start: old } : r));
  w.history = w.history.map((h) => ({ ...h, at: new Date(Date.now() - 7 * 36e5).toISOString() }));
  await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify(w) });
  const pv = await (await fetch(API + '/api/safety/preview', { headers: H(tok) })).json();
  const resp = pv.alerts.find((a) => a.kind === 'responding' && a.woId === 43018);
  console.log('3 responding alert:', !!resp, resp && resp.to.includes('oncall@example.com'), '| tech refused preview:', (await fetch(API + '/api/safety/preview', { headers: H(await login('tech@plenum.demo')) })).status);
  await sec.getByRole('button', { name: 'What would be sent now' }).click(); await m.waitForTimeout(1200);
  console.log('4 preview shown:', await m.getByRole('region', { name: 'Safety alerts due now' }).getByText(/Safety check: .* on site/).count() > 0);

  // 5 Day Done refused while Responding: server and My jobs on a phone
  const ttok = await login('tech@plenum.demo');
  const dd = await fetch(API + '/api/simple/daydone/9901', { method: 'PUT', headers: H(ttok), body: JSON.stringify({ id: 9901, personId: 1, date: new Date().toLocaleDateString('en-CA'), at: new Date().toISOString(), hours: 0, safe: true }) });
  const t = await signin(b, 'tech@plenum.demo', { ...devices['iPhone 13'] });
  await t.goto(B + '/my'); await t.waitForTimeout(2000);
  const close = t.getByRole('button', { name: /^Close my day/ });
  console.log('5 server:', dd.status, '| phone message:', await t.getByText(/still Responding on/).count(), '| button disabled:', await close.isDisabled(), '| safe ticked:', await t.getByLabel("I'm off site and safe").isChecked());

  // 6 job done → the box must be ticked (or a note given) before the day closes; 0 h asks first (accepted)
  w = (await boot()).workOrders.find((x) => x.id === 43018);
  w.roles = w.roles.map((r) => (r.personId === 1 ? { ...r, status: 'Complete' } : r));
  await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify(w) });
  await t.reload(); await t.waitForTimeout(2500);
  const before = await t.getByRole('button', { name: /^Close my day/ }).isDisabled();
  await t.getByLabel("I'm off site and safe").check();
  await t.getByRole('button', { name: 'Close my day', exact: true }).click(); await t.waitForTimeout(2000);
  const mine = (await boot()).dayDone.filter((d) => d.personId === 1 && d.date === new Date().toLocaleDateString('en-CA'));
  console.log('6 needs tick:', before, '| closed:', await t.getByText(/^Day closed at/).count(), '| saved safe:', mine.length === 1 && mine[0].safe, '| axe:', (await axe(t)).join(',') || 'clean');

  // 7 role alert on a work order role → planned once its time has passed
  await m.goto(B + '/work-orders/view?id=43015'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: /^Roles/ }).first().click(); await m.waitForTimeout(500);
  await m.getByRole('button', { name: /^Add alert for / }).first().click();
  const g = m.getByRole('group', { name: /^Alert for / }).first();
  const past = new Date(Date.now() - 36e5); past.setMinutes(past.getMinutes() - past.getTimezoneOffset());
  await g.getByLabel('Alert time').fill(past.toISOString().slice(0, 16)); await g.getByLabel('Alert status').selectOption('Complete');
  await g.getByRole('button', { name: 'Set' }).click(); await m.waitForTimeout(2000);
  // The role save can land a moment after the UI shows it on a slow runner: ask the server for up to ~10 s.
  let planned = false;
  for (let i = 0; i < 10 && !planned; i++) {
    const pv2 = await (await fetch(API + '/api/safety/preview', { headers: H(tok) })).json();
    planned = pv2.alerts.some((a) => a.kind === 'role-alert' && a.woId === 43015);
    if (!planned) await m.waitForTimeout(1000);
  }
  console.log('7 role alert:', await m.getByText(/Alert if not Complete by/).count() > 0, planned);

  // 8 units on a job from the tech's phone: a new unit and an existing one, then remove the new one
  await t.goto(B + '/work-orders/view?id=43018'); await t.waitForTimeout(2000);
  await t.getByRole('button', { name: 'Add unit' }).first().click();
  const grp = t.getByRole('group', { name: 'Add a unit to this work order' });
  await grp.getByRole('tab', { name: 'New unit' }).click();
  await grp.getByRole('button', { name: 'Create and add to job' }).click();
  const needType = await grp.getByRole('alert').textContent();
  await grp.getByLabel('Type *').fill('Exhaust Fan'); await grp.getByLabel('Tag').fill('EF-R2');
  await grp.getByRole('button', { name: 'Create and add to job' }).click(); await t.waitForTimeout(2500);
  const d1 = await boot(); const ef = d1.equipment.find((e) => e.tag === 'EF-R2');
  const wo = d1.workOrders.find((x) => x.equipmentIds.includes(ef && ef.id));
  console.log('8 new unit:', needType, '|', !!ef, ef && ef.type, '| on job:', !!wo, '| width ok:', await t.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await t.getByRole('button', { name: 'Remove EF-R2 from this work order' }).click(); await t.waitForTimeout(2000);
  console.log('9 removed:', !(await boot()).workOrders.find((x) => x.id === wo.id).equipmentIds.includes(ef.id), '| still on file:', (await boot()).equipment.some((e) => e.tag === 'EF-R2'));

  // 10 maintenance profile: units, second tech + hours, PO, filter instructions, December; generated WO carries them
  await m.goto(B + '/maintenance'); await m.waitForTimeout(1800);
  await m.getByRole('button', { name: 'DHW flush & anode – The Larchway', exact: true }).click();
  await m.waitForTimeout(600);
  const ed = m.locator('.card').filter({ has: m.getByRole('heading', { name: 'DHW flush & anode – The Larchway' }) }).first();
  await ed.getByRole('checkbox', { name: /B-1 / }).check();
  await ed.getByLabel('Apprentice / second tech').selectOption({ index: 1 });
  await ed.getByLabel('Apprentice / second tech hours').fill('2');
  await ed.getByLabel('PO', { exact: true }).fill('PO-R2-TEST');
  await ed.getByLabel('Filter order instructions').fill('Order from the usual supplier, deliver to site');
  await ed.getByRole('button', { name: 'Dec', exact: true }).click();
  await ed.getByRole('button', { name: 'Save' }).click(); await m.waitForTimeout(2000);
  const p2 = (await boot()).profiles.find((p) => p.id === 702);
  console.log('10 profile:', p2.equipmentIds.join(','), p2.techIds.length, JSON.stringify(p2.techHours), p2.po, !!p2.filterInstructions, p2.months.join(','), '| axe:', (await axe(m)).join(',') || 'clean');
  const badUnits = await fetch(API + '/api/profiles/702', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...p2, equipmentIds: [506] }) });
  console.log('11 unit from another building:', badUnits.status);
  await m.getByRole('button', { name: /^Generate \d+ work order/ }).click(); await m.waitForTimeout(2500);
  const g2 = (await boot()).workOrders.find((x) => x.profileId === 702);
  console.log('12 generated:', !!g2, g2 && g2.po, g2 && g2.roles.filter((r) => ['Primary Tech', 'Secondary Tech'].includes(r.type)).length, g2 && g2.equipmentIds.join(','), g2 && /Filters: /.test(g2.internalInstructions));

  await b.close();
})();
