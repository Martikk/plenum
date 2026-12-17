// Parity release R49: a statement and a quote statement include organizations at every level under the account, the
// same set the organization card totals (M-314; on screen and in the server PDF); Admin › Security policy is read-only
// for a user administrator who can't change company settings (M-704); R51: the card's outstanding amount says it's before GST; axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r49.example`; const pw = 'Family-R49-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Family Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async (tok = t) => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  // Harbour Group › Harbour West › Harbour Tower Strata (three levels)
  await put('/api/records/org/1', { id: 1, name: 'Harbour Group', categories: ['Customer'] });
  await put('/api/records/org/2', { id: 2, name: 'Harbour West', categories: ['Customer'], parentId: 1 });
  await put('/api/records/org/3', { id: 3, name: 'Harbour Tower Strata', categories: ['Customer'], parentId: 2 });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 3, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 3, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  const wt = demo.workOrders.find((w) => w.kind === 'WO');
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 3, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'No heat on 12' })).json();
  const q = await (await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Sent', quoteSentAt: new Date().toISOString(), customerRequest: 'Replace boiler pump' })).json();
  const today = ymd(new Date());
  const st = [];
  st.push((await put('/api/invoices/1', { id: 1, woId: w.id, date: today, status: 'Draft', progress: false, lines: [{ kind: 'Labour', description: 'Service', amount: 400 }] })).status);
  for (const s of ['Approved', 'Sent']) { const cur = (await boot()).invoices.find((i) => i.id === 1); st.push((await put('/api/invoices/1', { ...cur, status: s })).status); }

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 M-314: statement of the top organization lists the grandchild's invoice; each level does
  const stmt = async (org) => { await p.goto(B + `/print?doc=statement&org=${org}`); await p.waitForTimeout(2500); return p.locator('table tbody tr').filter({ hasText: `#${w.id}` }).count(); };
  const levels = [await stmt(1), await stmt(2), await stmt(3)];
  const due = (await p.getByText('Balance due').locator('..').innerText()).replace(/\s+/g, ' ').trim();
  await p.goto(B + '/print?doc=statement&org=1'); await p.waitForTimeout(2500);
  const ax1 = (await axe(p)).join(',') || 'clean';
  console.log('1 invoice steps:', st.join('/'), '| statement rows top/mid/leaf:', levels.join('/'), '|', due, '| axe:', ax1);

  // 2 quote statement of the top organization lists the grandchild's open quote
  await p.goto(B + '/print?doc=quotestatement&org=1'); await p.waitForTimeout(2500);
  const qrow = await p.locator('table tbody tr').filter({ hasText: `#${q.id}` }).count();
  // the organization card's outstanding total and the statement agree on which invoices count
  await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(2500); await layout(p, 'Modern');
  const card = await p.getByText(/Outstanding/).first().locator('..').innerText().catch(() => 'n/a');
  await layout(p, 'Classic');
  const classic = (await p.getByText(/^Outstanding before GST/).first().innerText().catch(() => 'n/a')).replace(/\s+/g, ' ').trim();
  await layout(p, 'Modern');
  console.log('2 quote statement row:', qrow, '| card:', card.replace(/\s+/g, ' ').trim().slice(0, 60), '| classic:', classic);

  // 3 server PDF statement (emailed to the customer) renders; which invoices it lists is covered by the API unit test r49
  const pdf = await fetch(API + '/api/pdf/statement/1', { headers: H(t) });
  console.log('3 server statement PDF:', pdf.status, pdf.headers.get('content-type'), (await pdf.arrayBuffer()).byteLength > 1000 ? 'non-empty' : 'EMPTY');

  // 4 M-704: a user administrator without "Change settings" sees the 2FA policy read-only, and the server agrees
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Uma Admin', initials: 'UA', group: 'Office', skills: [] });
  await put('/api/access-groups', { accessGroups: [{ id: 'user-admin', name: 'User admin', perms: ['users.manage'] }] });
  const uEmail = `uma+${stamp}@r49.example`;
  const created = await (await post('/api/users', { email: uEmail, password: 'Temp-Uma-2026', personId: 50, role: 'dispatcher' })).json();
  const uid = created.id ?? (await (await fetch(API + '/api/users', { headers: H(t) })).json()).find((u) => u.email === uEmail)?.id;
  await put('/api/users/' + uid, { groupId: 'user-admin' });
  const u0 = await login(uEmail, 'Temp-Uma-2026'); await post('/api/me/password', { current: 'Temp-Uma-2026', next: 'Uma-Admin-R49-2026' }, u0);
  const u = await login(uEmail, 'Uma-Admin-R49-2026');
  const api2fa = (await put('/api/settings', { ...(await boot(u)).settings, require2fa: 'all' }, u)).status;
  const p2 = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  await signIn(p2, uEmail, 'Uma-Admin-R49-2026');
  await p2.goto(B + '/admin'); await p2.waitForTimeout(2500);
  const sec = p2.locator('section').filter({ has: p2.getByRole('heading', { name: 'Security policy' }) });
  const uaView = { disabled: await sec.getByLabel('Require two-step sign-in for').isDisabled(), save: await sec.getByRole('button', { name: 'Save' }).count(), note: await sec.getByText('Only someone who can edit company settings can change this.').count() };
  const ax4 = (await axe(p2)).join(',') || 'clean';
  await p.goto(B + '/admin'); await p.waitForTimeout(2500);
  const osec = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Security policy' }) });
  const ownerView = { disabled: await osec.getByLabel('Require two-step sign-in for').isDisabled(), save: await osec.getByRole('button', { name: 'Save' }).count() };
  console.log('4 user admin: api', api2fa, '| select disabled', uaView.disabled, '| save buttons', uaView.save, '| note', uaView.note, '| owner disabled', ownerView.disabled, '| owner save', ownerView.save, '| axe:', ax4);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
