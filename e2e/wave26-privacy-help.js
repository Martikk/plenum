// Keyboard scheduling on Dispatch, Help guides, "Download my data", PIPEDA access and contact anonymization (server rules).
const { chromium } = require('playwright');
const fs = require('fs');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const json = async (dl) => JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
const ymd = (d) => d.toLocaleDateString('en-CA');
(async () => {
  const b = await chromium.launch();
  // 1 keyboard scheduling: Schedule… form on a backlog card, keyboard only
  const d = await signin(b, 'dispatch@plenum.demo');
  await d.goto(B + '/dispatch'); await d.waitForTimeout(2500);
  const card = d.locator('aside .card').filter({ hasText: '#43030' });
  await card.getByRole('button', { name: 'Schedule…' }).focus(); await d.keyboard.press('Enter');
  const form = d.getByRole('form', { name: /Schedule #43030/ });
  await form.getByLabel('Technician').selectOption({ label: 'Priya Nair' });
  const day = new Date(Date.now() + 2 * 864e5); if (day.getDay() === 0) day.setDate(day.getDate() + 1); if (day.getDay() === 6) day.setDate(day.getDate() + 2);
  await form.getByLabel('Date').fill(ymd(day)); await form.getByLabel('Start').fill('10:30'); await form.getByLabel('Hours').fill('2');
  await form.getByLabel('Hours').press('Enter'); await d.waitForTimeout(2000);
  const tok = await login('manager@plenum.demo');
  const w = await (await fetch(API + '/api/work-orders/43030', { headers: H(tok) })).json();
  const r = w.roles.find((x) => x.type === 'Primary Tech');
  const st = new Date(r.start), en = new Date(r.end);
  console.log('1 scheduled by keyboard:', r.personId === 2, ymd(st) === ymd(day) || st.toISOString().slice(0, 10) === ymd(day), st.getHours() + ':' + String(st.getMinutes()).padStart(2, '0'), (en - st) / 36e5 + 'h', '| backlog card gone:', await d.locator('aside .card').filter({ hasText: '#43030' }).count() === 0);
  // 2 a start past the end of the 24-hour board is refused with a message (night starts like 05:00 are allowed since R1)
  const c2 = d.locator('aside .card').first(); await c2.getByRole('button', { name: 'Schedule…' }).click();
  const f2 = d.getByRole('form', { name: /^Schedule #/ });
  await f2.getByLabel('Technician').selectOption({ index: 1 }); await f2.getByLabel('Start').fill('23:45'); await f2.getByRole('button', { name: 'Schedule', exact: true }).click(); await d.waitForTimeout(400);
  console.log('2 early start refused:', await d.getByText(/Pick a start between 0:00 and 23:30/).count());
  // 3 help: guide for the persona, tabs
  await d.goto(B + '/help'); await d.waitForTimeout(1200);
  console.log('3 help default tab:', await d.getByRole('tab', { selected: true }).innerText(), '| first task:', await d.locator('#guide h2').first().innerText());
  await d.getByRole('tab', { name: 'Technician' }).click();
  console.log('4 tech guide tasks:', (await d.locator('#guide h2').allInnerTexts()).join(' / '), '| links work:', await d.locator('#guide a[href="/my"]').count() > 0);
  // 5 tech downloads own data
  const t = await signin(b, 'tech@plenum.demo');
  await t.locator('header button:has-text("MB"), header button[aria-haspopup]').last().click().catch(() => {});
  await t.waitForTimeout(300);
  const [dl] = await Promise.all([t.waitForEvent('download'), t.getByRole('button', { name: 'Download my data' }).click()]);
  const mine = await json(dl);
  console.log('5 my data:', dl.suggestedFilename().replace(/\d{4}-\d{2}-\d{2}/, 'D'), '| person:', mine.person.name, '| roles>0', mine.roles.length > 0, '| time>0', mine.time.length > 0, '| account:', mine.accounts.map((a) => a.email).join(','), '| no secrets:', !JSON.stringify(mine).match(/password_hash|totp_secret|recovery/));
  // 6 server: tech can't read someone else's data; customer can read own
  const tt = await login('tech@plenum.demo');
  const other = await fetch(API + '/api/privacy/person/2', { headers: H(tt) });
  const ct = await login('customer@plenum.demo');
  const me = await (await fetch(API + '/api/me', { headers: H(ct) })).json();
  const own = await fetch(API + `/api/privacy/person/${me.person.id}`, { headers: H(ct) });
  const ownData = await own.json();
  console.log('6 tech → other person:', other.status, '| customer → own:', own.status, ownData.person.name, '| private notes excluded:', !JSON.stringify(ownData).includes('"flag":"Private"'));
  // 7 manager: person page privacy panel, download, anonymize a contact
  const m = await signin(b, 'manager@plenum.demo');
  // put a free-text mention on a work order first
  const wo = await (await fetch(API + '/api/work-orders/43012', { headers: H(tok) })).json();
  wo.history = [{ id: 990001, at: new Date().toISOString(), by: 'Dana Whitfield', kind: 'Note', text: 'Spoke with Helen Cho about lockbox access.' }, ...wo.history];
  await fetch(API + '/api/work-orders/43012', { method: 'PUT', headers: H(tok), body: JSON.stringify(wo) });
  await m.goto(B + '/people?id=40'); await m.waitForTimeout(2500);
  const panel = m.getByRole('region', { name: 'Personal information' });
  console.log('7 panel summary:', (await panel.locator('p').first().innerText()).replace(/\d+/g, 'N'));
  const [dl2] = await Promise.all([m.waitForEvent('download'), panel.getByRole('button', { name: 'Download their data' }).click()]);
  const hd = await json(dl2);
  console.log('8 export for Helen:', hd.person.name, '| mentions:', hd.mentions.length >= 1, '| accounts:', hd.accounts.length);
  await panel.getByRole('button', { name: 'Remove personal details' }).click(); await m.waitForTimeout(3000);
  console.log('9 after removal:', (await panel.getByRole('status').innerText()), '| review list:', (await panel.locator('li').allInnerTexts()).some((x) => x.includes('#43012') && x.includes('Helen Cho')));
  const boot = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const p40 = boot.people.find((x) => x.id === 40);
  console.log('10 server record:', p40.name, '| email gone:', !p40.email, '| phone gone:', !p40.phone, '| anonymizedAt set:', !!p40.anonymizedAt, '| still on roles:', boot.workOrders.some((x) => x.roles.some((r) => r.personId === 40)));
  const again = await fetch(API + '/api/privacy/person/40/anonymize', { method: 'POST', headers: H(tok) });
  const staff = await fetch(API + '/api/privacy/person/2/anonymize', { method: 'POST', headers: H(tok) });
  const byTech = await fetch(API + '/api/privacy/person/41/anonymize', { method: 'POST', headers: H(tt) });
  console.log('11 again:', again.status, '| staff:', staff.status, (await staff.json()).error, '| by tech:', byTech.status);
  const log = await (await fetch(API + '/api/audit', { headers: H(tok) })).json();
  console.log('12 audit:', ['privacy-export', 'privacy-anonymize'].map((a) => `${a}=${log.some((x) => x.action === a)}`).join(' '));
  await b.close();
})();
