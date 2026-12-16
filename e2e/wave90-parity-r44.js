// Parity release R44: a staff person's card shows their time summary (today, yesterday, weeks, months, each day)
// (M-246) and their reminders — tasks assigned to them, added from the card (M-306); classic card tabs; axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r44.example`; const pw = 'Hours-R44-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Hours Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body) => fetch(API + path, { method: m, headers: H(t), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/staff/51', { id: 51, kind: 'staff', name: 'Ada Other', initials: 'AO', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const today = ymd(new Date()); const yest = ymd(new Date(Date.now() - 864e5));
  await post('/api/work-orders', { ...base, customerRequest: 'No heat', time: [{ id: 1, personId: 50, date: today, hours: 2, type: 'Regular' }, { id: 2, personId: 50, date: yest, hours: 1.5, type: 'Regular' }, { id: 3, personId: 51, date: today, hours: 7, type: 'Regular' }] });
  await put('/api/simple/tasks/1', { id: 1, text: 'Renew gas ticket', assigneeId: 50, due: ymd(new Date(Date.now() + 5 * 864e5)), done: false, createdBy: 'Olive Owner', createdAt: new Date().toISOString() });
  await put('/api/simple/tasks/2', { id: 2, text: 'Not for Theo', assigneeId: 51, done: false, createdBy: 'Olive Owner', createdAt: new Date().toISOString() });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const tile = async (sec, k) => (await sec.locator('dl > div').filter({ has: p.locator(`dt:text-is("${k}")`) }).locator('dd').innerText()).trim();

  // 1 modern person card
  { await p.goto(B + '/people?id=50'); await p.waitForTimeout(3000);
    const hs = p.locator('section#person-hours'); const h = (await hs.locator('h2').innerText()).trim();
    const tasks = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Reminders & tasks · Theo Tech' }) });
    const items = await tasks.locator('li').allInnerTexts();
    await tasks.getByPlaceholder('Add a reminder…').fill('Safety course sign-up'); await tasks.getByPlaceholder('Add a reminder…').press('Enter'); await p.waitForTimeout(2000);
    const saved = (await boot()).tasks.find((x) => x.text === 'Safety course sign-up');
    console.log('1 card:', h, '| today', await tile(hs, 'Today'), '| yesterday', await tile(hs, 'Yesterday'), '| tasks', items.map((x) => x.split('\n')[0]).join(','), '| added for', saved?.assigneeId, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 2 classic card tabs
  { await layout(p, 'Classic'); await p.goto(B + '/people?id=50'); await p.waitForTimeout(2500);
    const tabs = (await p.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    await p.getByRole('tab', { name: /^Time Summary/ }).click(); await p.waitForTimeout(800);
    const hs = p.locator('section#person-hours'); const td = await tile(hs, 'Today');
    await p.getByRole('tab', { name: /^Reminder Notes/ }).click(); await p.waitForTimeout(800);
    const n = await p.getByText('Renew gas ticket').count();
    console.log('2 classic: tabs', tabs.filter((x) => /Time Summary|Reminder Notes/.test(x)).join(','), '| today', td, '| reminder shown', n > 0, '| axe:', (await axe(p)).join(',') || 'clean');
    await layout(p, 'Modern'); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
