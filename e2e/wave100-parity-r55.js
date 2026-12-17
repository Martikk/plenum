// Release R55 (M-139): the day-before visit reminder carries a signed link; the site contact confirms the visit or asks
// for another time without an account; the answer lands on the work order like a portal answer; the link stops
// answering once the visit is moved, can't be tampered with and isn't a session; axe; phone width.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const ymd = (d) => d.toLocaleDateString('en-CA');
const cell = async (table, rowText, header, keyHeader) => { const hs = (await table.locator('thead th').allInnerTexts()).map((x) => x.trim()); const rows = await table.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText.trim())));
  const k = keyHeader ? hs.indexOf(keyHeader) : -1; const row = rows.find((cs) => (k >= 0 ? cs[k] === rowText : cs.includes(rowText))); if (!hs.includes(header)) return 'no column'; return row ? (row[hs.indexOf(header)] ?? '').trim() : 'no row'; };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r55.example`; const pw = 'Visit-R55-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Visit Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const s0 = (await boot()).settings;
  await put('/api/settings', { ...s0, company: { ...s0.company, phone: '604-555-0100' }, autoEmail: { visitReminder: true } });
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/contact/2', { id: 2, name: 'Paula Site', initials: 'PS', kind: 'contact', email: 'paula@mock.example', orgId: 1 });
  const van = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver' }).format(d);
  const tomorrow = van(new Date(Date.now() + 864e5)); const start = `${tomorrow}T18:00:00.000Z`;
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  const wt = demo.workOrders.find((w) => w.kind === 'WO');
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, contractId: 1001, history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString(), closed: false, onHold: false, orgId: 1, buildingId: 1 };
  const roles = [{ id: 1, type: 'Primary Tech', personId: 1, status: 'Assigned', start, end: `${tomorrow}T20:00:00.000Z` }, { id: 2, type: 'Property Contact', personId: 2, status: 'Assigned' }];
  const w1 = await (await post('/api/work-orders', { ...base, customerRequest: 'Annual boiler service', roles })).json();
  const w2 = await (await post('/api/work-orders', { ...base, customerRequest: 'Rooftop unit noisy', roles })).json();
  const pre = (await (await fetch(API + '/api/mail/auto/preview', { headers: H(t) })).json()).messages.filter((m) => m.kind === 'auto-visit');
  const tok = (id) => { const m = pre.find((x) => x.woId === id); const u = m && m.body.match(/\/visit\?t=([\w.-]+)/); return u ? u[1] : ''; };
  const t1 = tok(w1.id); const t2 = tok(w2.id);
  const asSession = (await fetch(API + '/api/bootstrap', { headers: H(t1) })).status;
  console.log('1 reminders:', pre.length, '| to:', pre[0]?.to.join(','), '| link line:', /Please confirm the visit, or tell us you need another time:\n\S+\/visit\?t=/.test(pre[0]?.body ?? ''), '| links:', !!t1 && !!t2, '| link as a session:', asSession);

  // 2 site contact (no account) opens the link and confirms
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await p.goto(B + '/visit?t=' + t1); await p.waitForTimeout(2500);
  const card = p.getByRole('region', { name: /your visit/i });
  const shown = (await card.innerText()).replace(/\s+/g, ' ');
  const ax = (await axe(p)).join(',') || 'clean';
  console.log('2 page:', /Harbour Tower · 9 Quay St · WO #\d+/.test(shown), /Annual boiler service/.test(shown), /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \w+ \d+ at \d+:00 [ap]\.m\./.test(shown), '| call:', /Call 604-555-0100/.test(shown), '| no sign-in asked:', !p.url().includes('/login'), '| axe:', ax);
  await card.getByRole('button', { name: 'Confirm this time' }).click(); await p.waitForTimeout(1500);
  const st1 = (await card.getByRole('status').innerText()).trim();
  const r1 = (await boot()).workOrders.find((w) => w.id === w1.id);
  console.log('3 confirmed:', st1, '| role:', r1.roles[0].customerConfirmedStart === start, '| history:', r1.history[0].by, '-', r1.history[0].text.replace(/\d{4}-\d\d-\d\d \d\d:\d\d/, '<t>'));
  await p.reload(); await p.waitForTimeout(2000);
  console.log('4 reopened link:', (await card.getByRole('status').innerText()).trim(), '| buttons:', await card.getByRole('button').count());

  // 5 the other visit: ask for another time with a note (phone width)
  const m = await (await b.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  await m.goto(B + '/visit?t=' + t2); await m.waitForTimeout(2500);
  const c2 = m.getByRole('region', { name: /your visit/i });
  await c2.getByRole('button', { name: 'Need a different time' }).click();
  await c2.getByLabel('What time suits you? (optional)').fill('Mornings next week please');
  const scroll = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  await c2.getByRole('button', { name: 'Send' }).click(); await m.waitForTimeout(1500);
  const r2 = (await boot()).workOrders.find((w) => w.id === w2.id);
  console.log('5 change:', (await c2.getByRole('status').innerText()).trim(), '| note:', r2.roles[0].customerChange?.note, '| by:', r2.history[0].by, '| sideways scroll:', scroll);

  // 6 the office sees both answers on the work order
  const o = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await signIn(o, email, pw);
  const roleNote = async (id) => { await o.goto(B + '/work-orders/view?id=' + id); await o.waitForTimeout(2500); await o.getByRole('button', { name: /^Roles/ }).first().click().catch(() => {}); await o.waitForTimeout(400); const tx = await o.locator('main').innerText(); return (tx.match(/Customer (confirmed|asks to move[^\n\t]*)/) ?? ['-'])[0]; };
  console.log('6 work orders:', await roleNote(w1.id), '|', await roleNote(w2.id));

  // 7 visit moved: the old link stops answering; a tampered link is refused
  const cur = (await boot()).workOrders.find((w) => w.id === w1.id);
  const moved = `${tomorrow}T21:00:00.000Z`;
  await put('/api/work-orders/' + w1.id, { ...cur, roles: cur.roles.map((r) => (r.id === 1 ? { ...r, start: moved, end: `${tomorrow}T23:00:00.000Z` } : r)) });
  const g = await (await fetch(API + '/api/visit/' + t1)).json();
  const ans = await fetch(API + '/api/visit/' + t1, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answer: 'confirm' }) });
  await p.reload(); await p.waitForTimeout(2000); const movedPage = /moved since/.test(await card.innerText());
  const bad = t1.slice(0, -4) + (t1.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  const tam = await fetch(API + '/api/visit/' + bad);
  await p.goto(B + '/visit?t=' + bad); await p.waitForTimeout(2000);
  console.log('7 moved:', g.gone, '| answer after move:', ans.status, '| page:', movedPage, '| tampered:', tam.status, (await card.getByRole('alert').innerText()).trim());
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
