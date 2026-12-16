// Parity release R33: Alert / Pending notes on buildings, customers and units (M-633: on top of the card, shown on the
// site's work orders until resolved); reminders (tasks) in the History & notes register with a Reminder filter (M-692);
// saved-search description and Ctrl+Alt+digit shortcut (M-667); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r33.example`; const pw = 'Alert-R33-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Alert Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const w = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [{ ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' }], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'No heat', createdAt: new Date().toISOString() })).json();
  const badFlag = (await post('/api/record/building/1/notes', { text: 'x', flag: 'urgent' })).status;
  await post('/api/record/org/1/notes', { text: 'Pay by cheque only — no card', flag: 'alert' });
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 Building alert and pending notes: on top of the card, on the work order, resolved
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByLabel('Note on this building').fill('Dog on site — call ahead'); await p.getByLabel('Note flag').selectOption('alert');
    await p.getByRole('button', { name: 'Add note' }).click(); await p.waitForTimeout(1500);
    await p.getByLabel('Note on this building').fill('Confirm new gate code with caretaker'); await p.getByLabel('Note flag').selectOption('pending');
    await p.getByRole('button', { name: 'Add note' }).click(); await p.waitForTimeout(1500);
    const panel = p.getByRole('list', { name: 'Open alert and pending notes' });
    const items = await panel.locator('li').allInnerTexts();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(3000);
    const banner = await p.getByRole('alert').filter({ hasText: 'Dog on site' }).count(); const cust = await p.getByText('Pay by cheque only').count();
    const pend = await p.getByText('Confirm new gate code').count();
    await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500);
    await panel.locator('li').filter({ hasText: 'Dog on site' }).getByRole('button', { name: 'Resolve' }).click(); await p.waitForTimeout(1500);
    const after = await panel.locator('li').count(); const resolvedLine = await p.getByText(/resolved .* by owner\+/).count();
    await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(3000);
    const gone = await p.getByText('Dog on site').count();
    console.log('1 site alerts: panel', items.length, /^Alert/i.test(items[0] ?? ''), '| bad flag', badFlag, '| on WO', banner > 0, cust > 0, pend === 0, '| resolved', after === 1, resolvedLine > 0, gone === 0, '| axe:', ax); }

  // 2 History & notes: reminders and flagged record notes
  { await put('/api/simple/tasks/901', { id: 901, text: 'Call caretaker about keys', assigneeId: 50, done: false, woId: w.id, due: '2027-02-03', createdBy: 'x', createdAt: new Date().toISOString() });
    await p.goto(B + '/search?e=history&f.reminder=yes'); await p.waitForTimeout(3000);
    const n = (await p.locator('span:has-text("result")').first().innerText()).trim(); const txt = await p.getByText('Call caretaker about keys (due 2027-02-03)').count();
    await p.goto(B + '/search?e=history&f.open=yes&f.flag=Pending'); await p.waitForTimeout(3000);
    const pend = await p.getByText('Confirm new gate code with caretaker').count();
    console.log('2 history: reminders', n, txt > 0, '| open pending record note', pend > 0, '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 3 Saved search: description and Ctrl+Alt+digit
  { await p.goto(B + '/search?e=wo&f.alert=yes'); await p.waitForTimeout(2500);
    const answers = ['Jobs with an open alert', '', 'Morning check', '3']; p.on('dialog', (d) => d.accept(answers.shift() ?? ''));
    // Save search: name, then share? (accepted); edit: description, then shortcut digit.
    await p.getByRole('button', { name: 'Save search' }).click(); await p.waitForTimeout(1500);
    await p.getByRole('button', { name: 'Describe Jobs with an open alert' }).click(); await p.waitForTimeout(1500);
    const ss = (await (await fetch(API + '/api/bootstrap', { headers: H(t) })).json()).savedSearches.find((x) => x.name === 'Jobs with an open alert');
    const title = await p.locator('span[title*="Morning check"]').count();
    const bad = (await put('/api/saved-searches/' + ss.id, { ...ss, shortcut: 12 })).status;
    await p.goto(B + '/orgs'); await p.waitForTimeout(2000); await p.keyboard.press('Control+Alt+3'); await p.waitForTimeout(2000);
    console.log('3 saved search: description', ss.description, '| shortcut', ss.shortcut, '| tooltip', title > 0, '| bad shortcut', bad, '| Ctrl Alt 3 opens', /\/search\?.*alert=yes/.test(p.url())); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
