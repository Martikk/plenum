// Parity release R10 (technician app and notes). T-31: tech lands on My jobs, phone bottom bar (office nav hidden),
// one job card open at a time, labelled +h buttons, time on another date/type/note (server limits a tech to the last
// week), My hours totals. T-32: notify staff on a note (push + email). T-33: notice with a PDF/photo attachment.
// T-51: "Technicians now" merged with Day done; search finds customers, people, equipment tags and "my". axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });

async function signin(b, email, viewport = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', 'plenum-demo'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(2500);
  return p;
}

(async () => {
  const b = await chromium.launch();
  const tok = await login('manager@plenum.demo'); const ttok = await login('tech@plenum.demo');
  const boot = async (t = tok) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const ymd = (off) => { const d = new Date(Date.now() + off * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  { const w = (await boot()).workOrders.find((x) => x.id === 43012);   // a second, upcoming job for the tech
    if (!w.roles.some((r) => r.personId === 1)) await fetch(API + '/api/work-orders/43012', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...w, roles: [...w.roles, { id: Math.max(0, ...w.roles.map((r) => r.id)) + 1, type: 'Secondary Tech', personId: 1, status: 'Assigned', start: new Date(Date.now() + 2 * 864e5).toISOString() }] }) }); }

  // 1 tech lands on My jobs; phone bottom bar; office nav hidden; axe
  const t = await signin(b, 'tech@plenum.demo', { width: 375, height: 812 });
  const landed = new URL(t.url()).pathname;
  const bar = t.getByRole('navigation', { name: 'Technician' });
  const barItems = (await bar.locator('a,button').allInnerTexts()).map((x) => x.trim());
  const officeLinks = await t.locator('a[href="/invoices"],a[href="/reports"],a[href="/contracts"]').count();
  await bar.getByRole('button', { name: 'More' }).click(); await t.waitForTimeout(300);
  const more = (await t.getByRole('dialog', { name: 'More' }).locator('a').allInnerTexts()).map((x) => x.trim());
  await t.keyboard.press('Escape'); await t.waitForTimeout(200);
  console.log('1 landed:', landed, '| bar:', barItems.join(','), '| more:', more.join(','), '| office links:', officeLinks, '| axe:', (await axe(t)).join(',') || 'none');

  // 2 one card open at a time; labelled +h buttons
  const heads = t.locator('button[aria-expanded]').filter({ hasText: '#' });
  const n = await heads.count();
  const openBefore = await t.locator('button[aria-expanded="true"]').filter({ hasText: '#' }).count();
  if (n > 1) { await heads.nth(1).click(); await t.waitForTimeout(300); }
  const openAfter = await t.locator('button[aria-expanded="true"]').filter({ hasText: '#' }).count();
  const plus = await t.getByRole('button', { name: /^Add 1 hour to #\d+$/ }).count();
  console.log('2 cards:', n, '| open before/after:', openBefore, openAfter, '| "+1 h" labelled:', plus === 1);

  // 3 time on another date, type and note; server keeps a tech to the last week
  const mine = (await boot(ttok)).workOrders.find((w) => w.kind === 'WO' && !w.closed && w.roles.some((r) => r.personId === 1 && r.status === 'Responding'));
  const before = mine.time.length;
  const card = t.locator('.card').filter({ has: t.getByRole('button', { name: `Add 1 hour to #${mine.id}` }) });
  if (!(await card.count())) { await t.locator('button[aria-expanded]').filter({ hasText: `#${mine.id}` }).click(); await t.waitForTimeout(300); }
  const c = t.locator('.card').filter({ has: t.getByRole('button', { name: `Add 1 hour to #${mine.id}` }) });
  await c.getByText('Other date, type or note').click(); await t.waitForTimeout(200);
  await c.getByLabel('Date', { exact: true }).fill(ymd(-2)); await c.getByLabel('Hours', { exact: true }).fill('1.5'); await c.getByLabel(/^Type/).selectOption('OT 1.5'); await c.getByLabel('Note', { exact: true }).fill('Waited for parts');
  await c.getByRole('button', { name: 'Log time' }).click(); await t.waitForTimeout(2500);
  const after = (await boot(ttok)).workOrders.find((w) => w.id === mine.id);
  const ne = after.time.slice(before).find((x) => x.date === ymd(-2));
  const old = await fetch(API + '/api/work-orders/' + mine.id, { method: 'PUT', headers: H(ttok), body: JSON.stringify({ ...after, time: [...after.time, { id: 99001, personId: 1, date: ymd(-30), hours: 2, type: 'Regular' }] }) });
  const other = await fetch(API + '/api/work-orders/' + mine.id, { method: 'PUT', headers: H(ttok), body: JSON.stringify({ ...after, time: [...after.time, { id: 99002, personId: 2, date: ymd(0), hours: 2, type: 'Regular' }] }) });
  console.log('3 logged:', !!ne, ne?.hours, ne?.type, ne?.note, '| 30 days back refused:', old.status, '| for someone else refused:', other.status);

  // 4 My hours totals and week table
  await t.goto(B + '/my#my-hours'); await t.waitForTimeout(2000);
  const mh = t.locator('#my-hours');
  const dts = (await mh.locator('dt').allInnerTexts()).join(',');
  const rows = await mh.getByRole('table', { name: 'Hours by day' }).locator('tr').count();
  await mh.getByRole('button', { name: 'Previous week' }).click(); await t.waitForTimeout(200);
  const nextOn = await mh.getByRole('button', { name: 'Next week' }).isEnabled();
  console.log('4 totals:', dts, '| day rows + week:', rows, '| can step back:', nextOn, '| axe:', (await axe(t)).join(',') || 'none');

  // 5 a note that notifies staff: chip, history "told", mail to their login address, push queued
  const m = await signin(b, 'manager@plenum.demo');
  await m.goto(B + '/work-orders/view?id=' + mine.id); await m.waitForTimeout(2200);
  await m.getByRole('button', { name: /^History/ }).first().click(); await m.waitForTimeout(400);
  await m.getByPlaceholder('Add a note (visible to office)').fill('Parts arrive Thursday — please plan the return');
  await m.getByRole('button', { name: 'Notify…' }).click(); await m.getByLabel('Find staff to notify').fill('marco'); await m.waitForTimeout(200);
  await m.getByRole('button', { name: 'Marco Bellini' }).click(); await m.getByLabel('Find staff to notify').fill('priya'); await m.waitForTimeout(200); await m.getByRole('button', { name: 'Priya Nair' }).click(); await m.waitForTimeout(200);
  const chips = await m.getByRole('button', { name: /^Don't notify / }).count();
  await m.getByLabel('Note flag').locator('xpath=following-sibling::button').click(); await m.waitForTimeout(2500);
  const nw = await (async () => (await boot()).workOrders.find((w) => w.id === mine.id))();
  const note = nw.history.find((h) => h.text === 'Parts arrive Thursday — please plan the return');
  const mail = (await (await fetch(API + '/api/mail/log?wo=' + mine.id, { headers: H(tok) })).json()).find((x) => x.kind === 'note-notify');
  const told = await m.getByText(/told .*Marco Bellini/).count();
  const freeze = await fetch(API + '/api/work-orders/' + mine.id, { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...nw, history: nw.history.map((h) => (h.id === note.id ? { ...h, notify: [1] } : h)) }) });
  console.log('5 chips:', chips, '| saved notify:', JSON.stringify(note?.notify), '| told shown:', told > 0, '| mail to tech login:', !!mail && mail.recipients.includes('tech@plenum.demo'), /noted on WO #/.test(mail?.subject ?? ''), '| list frozen:', freeze.status);

  // 6 a company notice with a PDF attached; the tech can open it
  await m.goto(B + '/'); await m.waitForTimeout(2000);
  await m.getByRole('button', { name: 'Post a company notice' }).click(); await m.waitForTimeout(200);
  await m.getByPlaceholder(/Notice for everyone/).fill('New lockout/tagout procedure — read before Monday');
  await m.getByLabel('Attach a file to the notice').setInputFiles({ name: 'loto-procedure.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% e2e\n') });
  await m.waitForTimeout(1500);
  const chip = await m.getByRole('button', { name: 'Remove attachment' }).count();
  await m.getByRole('button', { name: 'Post', exact: true }).click(); await m.waitForTimeout(2500);
  const nt = (await boot()).notices?.find((x) => /lockout\/tagout/.test(x.text));
  const shown = await m.getByRole('button', { name: 'loto-procedure.pdf' }).count();
  const tf = nt?.file ? await fetch(API + '/api/files/' + nt.file.id, { headers: H(ttok) }) : null;
  const tget = tf ? (await tf.text()).startsWith('%PDF') : false;
  const custTok = await login('customer@plenum.demo');
  const cf = nt?.file ? (await fetch(API + '/api/files/' + nt.file.id, { headers: H(custTok) })).status : 0;
  const badRef = await fetch(API + '/api/notices', { method: 'PUT', headers: H(tok), body: JSON.stringify({ ...nt, id: undefined, text: 'x', file: { id: 999999, name: 'x.pdf', mime: 'application/pdf' } }) });
  console.log('6 attach chip:', chip, '| saved file:', nt?.file?.name, nt?.file?.mime, '| link on notice:', shown > 0, '| tech can open:', tf?.status, tget, '| customer:', cf, '| unknown file refused:', badRef.status >= 400);

  // 7 "Technicians now" merged with Day done
  const ts = m.locator('section').filter({ has: m.getByRole('heading', { name: 'Technicians now' }) });
  const ths = (await ts.locator('th').allInnerTexts()).map((x) => x.trim()).join(',');
  const trs = await ts.locator('tbody tr').count();
  const head = (await ts.innerText()).match(/Day done \d+\/\d+ closed/)?.[0];
  const oldPanel = await m.getByRole('heading', { name: /^Day status/ }).count();
  console.log('7 cols:', ths, '| rows:', trs, '| header:', !!head, '| old panel gone:', oldPanel === 0);

  // 8 search: customer, person, equipment tag, "my"
  const search = async (q, m_ = m) => { const m = m_; await m.keyboard.press('Control+k'); await m.waitForTimeout(300); await m.getByLabel('Search everything').fill(q); await m.waitForTimeout(300);
    const r = (await m.getByRole('dialog', { name: 'Search' }).locator('button span.uppercase').allInnerTexts()).map((x) => x.trim().toLowerCase()); await m.keyboard.press('Escape'); await m.waitForTimeout(200); return r; };
  const cust = await search('harbourline'); const pers = await search('bellini'); const eq = await search('B-1'); const my = await search('my', t);
  console.log('8 customer:', cust.includes('customer'), '| person:', pers.includes('person'), '| equipment:', eq.includes('equipment'), '| my:', my.length > 0 && my.every((k) => k === 'mine'));
  await b.close();
})();
