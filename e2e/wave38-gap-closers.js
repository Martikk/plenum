// Last GPP gaps: schedule colour by city / technician / work order; merge duplicate people, units and contracts;
// encrypted work-order notes (sealed on the server, author and private-notes readers only, every read logged);
// status emails to the customer and the unassigned-work alert; clickable KPI tiles; invoice detail saved on the
// contract; copy a unit, a contract and a maintenance profile; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const api = async (tok, path, init = {}) => fetch(API + path, { ...init, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(init.headers ?? {}) } });
const boot = async (tok) => (await api(tok, '/api/bootstrap')).json();
async function signin(b, email) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo');
  const m = await signin(b, 'manager@plenum.demo');

  // 1 schedule colours
  await m.goto(B + '/dispatch'); await m.waitForTimeout(1500);
  const sel = m.getByLabel('Colour blocks by');
  console.log('1 colour options:', (await sel.locator('option').allInnerTexts()).join(' | '));
  await sel.selectOption('city'); await m.waitForTimeout(300);
  const cities = [...new Set((await boot(tok)).buildings.map((x) => x.city))].sort();
  const legend = await m.locator('main').innerText();
  console.log('2 city legend lists every city:', cities.every((c) => legend.includes(c)));
  await sel.selectOption('tech'); await m.waitForTimeout(300);
  console.log('3 tech legend:', (await m.locator('main').innerText()).includes('Marco Bellini'));
  await sel.selectOption('wo'); await m.waitForTimeout(300);
  console.log('4 wo legend:', await m.getByText('Each work order has its own colour').count());
  console.log('5 dispatch axe:', (await axe(m)).join(',') || 'clean');
  await sel.selectOption('status');

  // 6 copy a unit, then merge the copy back into the original
  await m.goto(B + '/equipment?id=502'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Copy unit' }).click(); await m.waitForTimeout(2500);
  const copyId = Number(new URL(m.url()).searchParams.get('id'));
  const copied = (await boot(tok)).equipment.find((e) => e.id === copyId);
  console.log('6 unit copied:', copyId !== 502, '| tag:', copied?.tag, '| serial kept:', !!copied?.serial, '| building:', copied?.buildingId);
  await m.goto(B + '/equipment?id=502'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'More actions' }).click(); await m.getByRole('menuitem', { name: /Merge duplicate/ }).click();
  await m.getByLabel('Duplicate unit to fold into this one').selectOption(String(copyId));
  await m.getByRole('button', { name: 'Merge', exact: true }).click(); await m.waitForTimeout(2500);
  console.log('7 unit merged:', await m.getByText(/^Merged\./).count(), '| copy gone:', !(await boot(tok)).equipment.some((e) => e.id === copyId));
  // units in different buildings refuse
  const bad = await api(tok, '/api/merge', { method: 'POST', body: JSON.stringify({ kind: 'equipment', keepId: 501, dropId: 504 }) });
  console.log('8 other building:', bad.status, (await bad.json()).error);

  // 9 copy a contract, a work order onto the copy, merge the copy back
  await m.goto(B + '/contracts/view?id=1002'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Copy contract' }).click(); await m.waitForTimeout(2500);
  const cId = Number(new URL(m.url()).searchParams.get('id'));
  let d = await boot(tok);
  const cc = d.contracts.find((c) => c.id === cId);
  console.log('9 contract copied:', cId > 1002, '| same customer:', cc?.orgId === 2, '| starts today:', cc?.start === new Date().toLocaleDateString('en-CA'), '| rate log:', (cc?.rateLog ?? []).length);
  const wo = d.workOrders.find((w) => w.contractId === 1002);
  await api(tok, `/api/work-orders/${wo.id}`, { method: 'PUT', body: JSON.stringify({ ...wo, contractId: cId }) });
  const onCopy = (await boot(tok)).workOrders.find((w) => w.id === wo.id)?.contractId === cId;
  await m.goto(B + '/contracts/view?id=1002'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'More actions' }).click(); await m.getByRole('menuitem', { name: /Merge duplicate/ }).click();
  await m.getByLabel('Duplicate contract to fold into this one').selectOption(String(cId));
  await m.getByRole('button', { name: 'Merge', exact: true }).click(); await m.waitForTimeout(2500);
  d = await boot(tok);
  console.log('10 contract merged:', !d.contracts.some((c) => c.id === cId), '| was on the copy:', onCopy, '| work order back on 1002:', d.workOrders.find((w) => w.id === wo.id)?.contractId === 1002);

  // 11 duplicate customer contact: merge fills the missing phone and moves the roles
  const keep = d.people.find((p) => p.id === 40);
  const dupId = 990;
  await api(tok, `/api/records/contact/${dupId}`, { method: 'PUT', body: JSON.stringify({ id: dupId, name: keep.name, initials: keep.initials, kind: 'contact', orgId: keep.orgId, phone: '604-555-0199' }) });
  const roleWo = d.workOrders.find((w) => w.roles.some((r) => r.personId === 40));
  await api(tok, `/api/work-orders/${roleWo.id}`, { method: 'PUT', body: JSON.stringify({ ...roleWo, roles: roleWo.roles.map((r) => (r.personId === 40 ? { ...r, personId: dupId } : r)) }) });
  const keepPhone = keep.phone;
  const dupRole = (await boot(tok)).workOrders.find((w) => w.id === roleWo.id).roles.some((r) => r.personId === dupId);
  await m.goto(B + '/people?id=40'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'More actions' }).click(); await m.getByRole('menuitem', { name: /Merge duplicate/ }).click();
  await m.getByLabel('Duplicate person to fold into this one').selectOption(String(dupId));
  await m.getByRole('button', { name: 'Merge', exact: true }).click(); await m.waitForTimeout(2500);
  d = await boot(tok);
  console.log('11 person merged:', !d.people.some((p) => p.id === dupId), '| role was on the duplicate:', dupRole, '| role moved:', d.workOrders.find((w) => w.id === roleWo.id).roles.some((r) => r.personId === 40), '| phone:', keepPhone ? 'kept own' : d.people.find((p) => p.id === 40).phone);
  const mix = await api(tok, '/api/merge', { method: 'POST', body: JSON.stringify({ kind: 'person', keepId: 1, dropId: 40 }) });
  console.log('12 staff + contact:', mix.status, (await mix.json()).error);
  const accts = await api(tok, '/api/merge', { method: 'POST', body: JSON.stringify({ kind: 'person', keepId: 21, dropId: 22 }) });
  console.log('13 both have logins:', accts.status, (await accts.json()).error);

  // 14 encrypted note: dispatcher writes it, the record holds only a placeholder
  const dsp = await signin(b, 'dispatch@plenum.demo');
  await dsp.goto(B + '/work-orders/view?id=43018'); await dsp.waitForTimeout(1500);
  await dsp.getByRole('button', { name: /^History/ }).click(); await dsp.waitForTimeout(400);
  await dsp.getByLabel('Note flag').selectOption('Encrypted');
  await dsp.getByPlaceholder(/^Encrypted note/).fill('Gate code 4471#, alarm panel behind the boiler room door');
  await dsp.getByPlaceholder(/^Encrypted note/).press('Enter'); await dsp.waitForTimeout(2500);
  const w43018 = (await boot(tok)).workOrders.find((w) => w.id === 43018);
  const enc = w43018.history.find((h) => h.flag === 'Encrypted');
  console.log('14 placeholder only:', enc?.text, '| plaintext in record:', JSON.stringify(w43018).includes('4471'));
  await dsp.getByRole('button', { name: /^Show encrypted note/ }).first().click(); await dsp.waitForTimeout(1200);
  console.log('15 author reads it:', await dsp.getByText('Gate code 4471#').count());
  const dTok = await login('dispatch@plenum.demo'); const tTok = await login('tech@plenum.demo');
  const asTech = await api(tTok, `/api/secure/wo/43018/notes/${enc.id}`);
  const asMgr = await api(tok, `/api/secure/wo/43018/notes/${enc.id}`);
  console.log('16 tech:', asTech.status, '| manager:', asMgr.status, (await asMgr.json()).text?.startsWith('Gate code'));
  // a save from a screen that hadn't seen the note keeps it; a save can't invent one
  const stale = { ...w43018, history: w43018.history.filter((h) => h.id !== enc.id) };
  await api(dTok, '/api/work-orders/43018', { method: 'PUT', body: JSON.stringify(stale) });
  const after = (await boot(tok)).workOrders.find((w) => w.id === 43018);
  const forged = await api(dTok, '/api/work-orders/43018', { method: 'PUT', body: JSON.stringify({ ...after, history: [{ id: 777, at: new Date().toISOString(), by: 'x', kind: 'Note', text: 'Encrypted note', flag: 'Encrypted' }, ...after.history] }) });
  console.log('17 kept after stale save:', after.history.some((h) => h.id === enc.id), '| forged:', forged.status);
  const reads = await (await api(tok, '/api/activity?kind=wo&entityId=43018')).json();
  console.log('18 reads logged:', reads.rows.filter((r) => r.action.startsWith('reveal-note')).length);

  // 19 status emails + unassigned alert: settings and preview
  // an unassigned work order opened four days ago
  const aeBefore = (await boot(tok)).settings.autoEmail ?? {};
  const un = (await boot(tok)).workOrders.find((w) => w.id === 43030);
  await api(tok, '/api/work-orders/43030', { method: 'PUT', body: JSON.stringify({ ...un, createdAt: new Date(Date.now() - 4 * 864e5).toISOString() }) });
  await m.goto(B + '/settings'); await m.waitForTimeout(1500);
  await m.getByRole('checkbox', { name: /^Status emails to the customer/ }).check(); await m.waitForTimeout(800);
  await m.getByRole('checkbox', { name: /^Unassigned work alert/ }).check(); await m.waitForTimeout(800);
  await m.getByLabel('Send the alert to').fill('dispatch@example.com'); await m.getByRole('heading', { name: 'Automatic emails' }).click(); await m.waitForTimeout(2000);
  const st = (await boot(tok)).settings.autoEmail;
  console.log('19 saved:', !!st.statusEmails, !!st.statusSince, !!st.staleAlert, (st.staleTo ?? []).join(','));
  const pv = await (await api(tok, '/api/mail/auto/preview')).json();
  // The alert only goes out from 7:00 Vancouver time: before that it must be absent, after it present.
  const vanHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Vancouver', hour: '2-digit', hour12: false }).format(new Date()));
  const hasStale = pv.messages.some((x) => x.kind === 'auto-stale' && /unassigned for over 2 days/.test(x.subject));
  console.log('20 preview has unassigned alert:', vanHour >= 7 ? hasStale : !hasStale);
  console.log('21 settings axe:', (await axe(m)).join(',') || 'clean');
  // leave automatic emails as they were (settings survive the demo reset between waves)
  await api(tok, '/api/settings', { method: 'PUT', body: JSON.stringify({ ...(await boot(tok)).settings, autoEmail: aeBefore }) });

  // 22 KPI tile opens the records
  await m.goto(B + '/reports'); await m.waitForTimeout(2500);
  const tile = m.getByRole('link', { name: /^Open work orders: / });
  const n = (await tile.getAttribute('aria-label')).match(/: (\d+)\./)[1];
  await tile.click(); await m.waitForTimeout(2000);
  const url = new URL(m.url());
  console.log('22 tile →', url.pathname, url.searchParams.get('f.open'), '| count matches:', (await m.locator('span:has-text("result")').first().innerText()).trim().startsWith(n + ' '));
  await m.goto(B + '/reports'); await m.waitForTimeout(2500);
  console.log('23 tiles that open search:', await m.getByRole('link', { name: /Show the records$/ }).count(), '| axe:', (await axe(m)).join(',') || 'clean');

  // 24 invoice detail from the contract
  const inv = (await boot(tok)).invoices.find((i) => i.id === 31002);
  const w = (await boot(tok)).workOrders.find((x) => x.id === inv.woId);
  const c = (await boot(tok)).contracts.find((x) => x.id === w.contractId);
  await m.goto(B + `/print?doc=invoice&id=${inv.id}`); await m.waitForTimeout(1500);
  const before = await m.getByText('Detail · labour').count();
  await api(tok, `/api/contracts/${c.id}`, { method: 'PUT', body: JSON.stringify({ ...c, invoiceDetail: true }) });
  await m.goto(B + '/'); await m.waitForTimeout(1500);
  await m.goto(B + `/print?doc=invoice&id=${inv.id}`); await m.waitForTimeout(1500);
  const on = await m.getByText('Detail · labour').count();
  await m.goto(B + `/print?doc=invoice&id=${inv.id}&detail=0`); await m.waitForTimeout(1200);
  console.log('24 detail: before', before, '| contract on', on, '| this print off', await m.getByText('Detail · labour').count());

  // 25 copy a maintenance profile: inactive copy, nothing generated yet
  await m.goto(B + '/maintenance'); await m.waitForTimeout(1500);
  await m.getByRole('button', { name: 'Copy profile Quarterly boiler PM – The Larchway' }).click(); await m.waitForTimeout(2500);
  const pc = (await boot(tok)).profiles.find((p) => p.name === 'Quarterly boiler PM – The Larchway (copy)');
  console.log('25 profile copied:', !!pc, '| active:', pc?.active, '| generated:', pc?.generated.length);
  await b.close();
})();
