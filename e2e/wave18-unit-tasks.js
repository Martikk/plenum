// Tasks per equipment type on every unit of a work order (GPP "show tasks"), readings with specs, alerts, history.
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000'; const D = process.argv[2];
const api = (path, token, init = {}) => fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } });
async function signin(b, email, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200);
  await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); return p;
}
(async () => {
  const b = await chromium.launch();
  // 1 tech on the phone: RTU-3 on today's job
  const t = await signin(b, 'tech@plenum.demo', true);
  await t.goto(B + '/my'); await t.waitForTimeout(2500);
  const card = t.locator('.card').filter({ hasText: '#43018' }).first();
  const btn = card.getByRole('button', { name: /Tasks 0\/8/ });
  console.log('1 tasks button on RTU-3:', await btn.count());
  await btn.click(); await t.waitForTimeout(300);
  await card.getByLabel('Replace filters (record size)').check(); await t.waitForTimeout(300);
  await card.getByLabel('RTU-3 Suction pressure').fill('118'); await card.getByLabel('RTU-3 Suction pressure').press('Enter');
  await card.getByLabel('RTU-3 Superheat').fill('22'); await card.getByLabel('RTU-3 Superheat').press('Enter'); await t.waitForTimeout(2500);
  console.log('2 after entries:', (await card.getByRole('button', { name: /Tasks/ }).innerText()).replace(/\s+/g, ' '), '| flagged:', await card.locator('[aria-invalid=true]').count(), '| summary:', await card.getByText(/out of spec/).innerText().catch(() => 'none'));
  await t.screenshot({ path: D + '/unit-tasks-phone.png', fullPage: true });
  // 3 saved on the server, alert note posted
  const mgr = (await (await api('/api/auth/login', null, { method: 'POST', body: JSON.stringify({ email: 'manager@plenum.demo', password: 'plenum-demo' }) })).json()).token;
  const wo = await (await api('/api/work-orders/43018', mgr)).json();
  const u = wo.unitChecks?.['506'];
  console.log('3 server: superheat', u?.items.find((i) => i.text === 'Superheat')?.value, 'out', u?.items.find((i) => i.text === 'Superheat')?.out, '| filters done by', u?.items[0].by, '| alert:', wo.history.find((h) => h.flag === 'Alert' && h.text.includes('Superheat'))?.text);
  // 4 office: PM with seven units
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/work-orders/view?id=43012'); await m.waitForTimeout(2500);
  const eq = m.locator('.card').filter({ has: m.getByText('Equipment', { exact: true }) }).first();
  console.log('4 PM progress:', await eq.getByText(/units? done/).innerText(), '| units listed:', await eq.locator('li').filter({ has: m.locator('a[href^="/equipment"]') }).count());
  await eq.locator('li').filter({ hasText: 'ET-1' }).getByRole('button', { name: /Tasks/ }).click();
  await m.getByLabel('ET-1 Measure pre-charge pressure').fill('12'); await m.getByLabel('ET-1 Measure pre-charge pressure').press('Enter'); await m.waitForTimeout(300);
  for (const l of ['Inspect tank for corrosion', 'Verify proper installation and isolation valve operation']) { await m.getByLabel(l).check(); await m.waitForTimeout(300); }
  await m.waitForTimeout(1500);
  console.log('5 after ET-1:', await eq.getByText(/units? done/).innerText(), '| ET-1 button:', (await eq.locator('li').filter({ hasText: 'ET-1' }).getByRole('button', { name: /Tasks/ }).innerText()).replace(/\s+/g, ' '));
  await eq.locator('li').filter({ hasText: 'PRV-1' }).getByRole('button', { name: /Tasks/ }).click(); await m.waitForTimeout(300);
  console.log('6 PRV-1 uses Pressure reducing valve tasks:', await m.getByLabel('PRV-1 Inlet pressure').count(), '| B-1 tasks:', (await eq.locator('li').filter({ hasText: 'B-1' }).getByRole('button', { name: /Tasks/ }).innerText()).replace(/\s+/g, ' '));
  await m.screenshot({ path: D + '/unit-tasks-office.png', fullPage: true });
  // 7 readings history on the unit
  await m.goto(B + '/equipment?id=506'); await m.waitForTimeout(2500);
  console.log('7 RTU-3 readings rows:', await m.locator('section:has-text("Readings") tbody tr').count(), '|', (await m.locator('section:has-text("Readings") tbody tr').first().innerText()).replace(/\s+/g, ' ').slice(0, 90));
  // 8 a type without tasks → office can set them up from there
  await m.goto(B + '/work-orders/view?id=43024'); await m.waitForTimeout(2000);
  const ch = await m.locator('li').filter({ hasText: 'CH-1' }).innerText().catch(() => 'n/a');
  console.log('8 chiller unit:', ch.replace(/\s+/g, ' ').slice(0, 60));
  await m.goto(B + '/procedures?type=Chiller'); await m.waitForTimeout(2000);
  console.log('9 new-procedure form prefilled:', await m.locator('input[list=proc-types]').inputValue(), '| standard library button:', await m.getByRole('button', { name: /Add standard PM tasks/ }).count(), '| PRV card:', await m.getByText('(also PRV)').count());
  // 10 a new company gets the standard library in one click
  const stamp = Date.now();
  const nc = (await (await api('/api/signup', null, { method: 'POST', body: JSON.stringify({ company: `Unit Tasks Co ${stamp}`, name: 'Owner', email: `owner+${stamp}@unittasks.example`, password: 'Unit-Tasks-2026' }) })).json());
  const p2 = await (await b.newContext()).newPage();
  await p2.goto(B + '/login'); await p2.waitForTimeout(1000); await p2.fill('input[type=email]', `owner+${stamp}@unittasks.example`); await p2.fill('input[type=password]', 'Unit-Tasks-2026'); await p2.click('button:has-text("Sign in")'); await p2.waitForTimeout(3000);
  await p2.goto(B + '/procedures'); await p2.waitForTimeout(2000);
  const lib = p2.getByRole('button', { name: /Add standard PM tasks/ }); console.log('10 new company library button:', (await lib.innerText().catch(() => 'none')).trim());
  await lib.click(); await p2.waitForTimeout(3000);
  const boot = await (await api('/api/bootstrap', nc.token)).json();
  console.log('11 saved procedures:', boot.procedures.length, '| PRV alias saved:', boot.procedures.some((x) => (x.aliases || []).includes('PRV')));
  await b.close();
})();
