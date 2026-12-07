// Closed accounting period (UI + server), encrypted site access codes (reveal logged, techs can read, customers can't),
// saved searches on the account (private / shared, migration from browser storage, owner-only changes).
const { chromium } = require('playwright');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
async function signin(b, email, init) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Open Burnaby work' : undefined));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const ymd = (d) => d.toLocaleDateString('en-CA');
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const m = await signin(b, 'manager@plenum.demo');
  // 1 close the books through yesterday
  const yday = ymd(new Date(Date.now() - 864e5));
  await m.goto(B + '/settings'); await m.waitForTimeout(2000);
  const sec = m.getByRole('region', { name: 'Closed accounting period' });
  await sec.getByLabel('Close through').fill(yday); await sec.getByRole('button', { name: 'Close books' }).click(); await m.waitForTimeout(1500);
  const st = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  console.log('1 books closed through yesterday:', st.settings.booksClosedThrough === yday, '| text:', (await sec.locator('p').innerText()).startsWith('Books are closed through'));
  // 2 UI refuses removing a locked time entry on WO 43018 (time a few days back) and shows the lock mark
  await m.goto(B + '/work-orders/view?id=43018'); await m.waitForTimeout(2000);
  await m.getByRole('button', { name: /^Time/ }).click(); await m.waitForTimeout(400);
  console.log('2 lock marks on time rows:', await m.locator('svg[aria-label="In closed period"]').count() > 0);
  const before = (await (await fetch(API + '/api/work-orders/43018', { headers: H(tok) })).json()).time.length;
  await m.locator('tr').filter({ has: m.locator('svg[aria-label="In closed period"]') }).first().getByRole('button', { name: /Remove|Delete/ }).click().catch(() => {});
  await m.waitForTimeout(1500);
  console.log('3 refused locally:', await m.getByText(/Books are closed through/).count() > 0, '| server unchanged:', (await (await fetch(API + '/api/work-orders/43018', { headers: H(tok) })).json()).time.length === before);
  // 4 server refuses too (direct API), and allows time dated today
  const w = await (await fetch(API + '/api/work-orders/43018', { headers: H(tok) })).json();
  const bad = await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, time: [...w.time, { id: 77001, personId: 6, date: yday, hours: 1, type: 'Regular' }] }) });
  const ok = await fetch(API + '/api/work-orders/43018', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, time: [...w.time, { id: 77002, personId: 6, date: ymd(new Date()), hours: 1, type: 'Regular' }] }) });
  console.log('4 server: back-dated time', bad.status, (await bad.json()).error.slice(0, 40), '| today', ok.status);
  // 5 invoices dated in the period: only Sent → Paid
  const invs = st.invoices; const sent = invs.find((i) => i.status === 'Sent' && i.date <= yday);
  const edit = await fetch(API + `/api/invoices/${sent.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...sent, lines: [...sent.lines, { kind: 'Labour', description: 'late add', amount: 10 }] }) });
  const paid = await fetch(API + `/api/invoices/${sent.id}`, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...sent, status: 'Paid' }) });
  console.log('5 locked invoice edit:', edit.status, '| mark paid:', paid.status);
  const future = await fetch(API + '/api/settings', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...st.settings, booksClosedThrough: '2099-01-01' }) });
  console.log('6 closing a future date:', future.status, (await future.json()).error);
  // 7 reopen
  await m.goto(B + '/settings'); await m.waitForTimeout(1500);
  await m.getByRole('region', { name: 'Closed accounting period' }).getByRole('button', { name: 'Reopen' }).click(); await m.waitForTimeout(1500);
  console.log('7 reopened:', !(await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).settings.booksClosedThrough);
  // 8 access codes: office adds on a building
  await m.goto(B + '/buildings'); await m.waitForTimeout(1500);
  const g = m.getByRole('group', { name: 'Access codes for The Larchway' });
  await g.getByRole('button', { name: 'Edit access codes for The Larchway' }).click();
  await g.getByLabel('Codes').fill('Lockbox P1 gate: 4471\nAlarm: 0912#'); await g.getByRole('button', { name: 'Save codes' }).click(); await m.waitForTimeout(1500);
  const boot = await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const b101 = boot.buildings.find((x) => x.id === 101);
  console.log('8 saved: hasCodes', b101.hasCodes, '| codes absent from sign-in data:', !JSON.stringify(boot).includes('4471'));
  // 9 tech reveals on the job; hide after; reveal logged
  const t = await signin(b, 'tech@plenum.demo');
  await t.goto(B + '/work-orders/view?id=43012'); await t.waitForTimeout(2000);
  const tg = t.getByRole('group', { name: 'Access codes for The Larchway' });
  console.log('9 before reveal shows code:', await t.getByText('4471').count());
  await tg.getByRole('button', { name: 'Reveal' }).click(); await t.waitForTimeout(1200);
  console.log('10 revealed:', (await tg.locator('pre').innerText()).replace(/\n/g, ' | '), '| countdown:', /Hide\s*\d+s/.test(await tg.getByRole('button', { name: /Hide/ }).innerText()), '| tech edit button:', await tg.getByRole('button', { name: /Edit access codes/ }).count());
  const audit = await (await fetch(API + '/api/audit', { headers: H(tok) })).json();
  console.log('11 audit:', audit.filter((a) => a.action === 'reveal-codes' && a.entity_id === 101).length >= 1, audit.some((a) => a.action === 'set-codes'));
  const tt = await login('tech@plenum.demo'); const ct = await login('customer@plenum.demo');
  const techPut = await fetch(API + '/api/secure/building/101', { method: 'PUT', headers: H(tt), body: JSON.stringify({ text: 'x' }) });
  const custGet = await fetch(API + '/api/secure/building/101', { headers: H(ct) });
  const recPut = await fetch(API + '/api/records/building/101', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...b101, hasCodes: false }) });
  const after = (await (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json()).buildings.find((x) => x.id === 101);
  console.log('12 tech edit:', techPut.status, '| customer read:', custGet.status, '| record save keeps flag:', recPut.status, after.hasCodes);
  // 13 saved searches: migrate from browser storage, save shared, visible to a colleague, not editable by them
  const old = { wo: [{ name: 'Old browser search', qs: 'e=wo&f.status=Unassigned' }] };
  const c = await signin(b, 'coordinator@plenum.demo', `try { localStorage.setItem('plenum-saved-searches', ${JSON.stringify(JSON.stringify(old))}); } catch {}`);
  await c.goto(B + '/search?e=wo&f.zone=Burnaby%20%2F%20Tri-Cities'); await c.waitForTimeout(2500);
  await c.getByRole('button', { name: 'Save search' }).click(); await c.waitForTimeout(2000);
  const ctk = await login('coordinator@plenum.demo');
  const mine = (await (await fetch(API + '/api/bootstrap', { headers: H(ctk) })).json()).savedSearches;
  console.log('13 coordinator saved:', mine.map((x) => `${x.name}${x.shared ? ' (shared)' : ''}`).sort().join(' | '), '| browser copy cleared:', await c.evaluate(() => localStorage.getItem('plenum-saved-searches')) === null);
  const dsp = await login('dispatch@plenum.demo');
  const seen = (await (await fetch(API + '/api/bootstrap', { headers: H(dsp) })).json()).savedSearches.map((x) => x.name);
  const shared = mine.find((x) => x.shared);
  const steal = await fetch(API + `/api/saved-searches/${shared.id}`, { method: 'PUT', headers: H(dsp), body: JSON.stringify({ ...shared, name: 'mine now' }) });
  const del = await fetch(API + `/api/saved-searches/${mine.find((x) => !x.shared).id}`, { method: 'DELETE', headers: H(dsp) });
  console.log('14 dispatcher sees:', seen.join(' | '), '| edit other\'s:', steal.status, '| delete other\'s private:', del.status);
  await b.close();
})();
