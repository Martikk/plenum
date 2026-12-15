// Parity release R20: contract card bulk statuses (quotes → Sent / Approved, approved invoices → Sent); staff team leader
// (field, server check, People search filter and column); search Columns chooser remembered per register; axe.
// Bulk statuses and the team leader run in a fresh company so the demo data is untouched.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async (t = tok) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const put = (path, body, t = tok) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body, t = tok) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await signIn(m, 'manager@plenum.demo', 'plenum-demo');
  const heads = async (p) => (await p.locator('section#classic-results table thead th').allInnerTexts()).map((x) => x.replace(/[↑↓]/g, '').trim()).filter(Boolean);

  // 1 search Columns: hide Email on People, survives a reload; All filters stays open; Show all columns restores
  { await m.goto(B + '/search?e=person'); await m.waitForTimeout(2200); await layout(m, 'Modern'); await m.goto(B + '/search?e=person'); await m.waitForTimeout(2200);
    const before = (await heads(m)).includes('Email');
    await m.getByText(/^Columns/).click(); await m.getByRole('group', { name: 'Show columns' }).getByLabel('Email').uncheck(); await m.waitForTimeout(300);
    await m.reload(); await m.waitForTimeout(2500);
    const after = (await heads(m)).includes('Email'); const label = (await m.locator('summary:has-text("Columns")').innerText()).trim();
    const ax = (await axe(m)).join(',') || 'clean';
    await m.getByText(/^Columns/).click(); await m.getByRole('button', { name: 'Show all columns' }).click(); await m.waitForTimeout(300);
    const restored = (await heads(m)).includes('Email');
    await m.goto(B + '/search?e=wo'); await m.waitForTimeout(2200); await m.getByRole('button', { name: /^All \d+ filters/ }).click();
    await m.reload(); await m.waitForTimeout(2500); const filtersOpen = await m.getByRole('button', { name: 'Fewer filters' }).count();
    await m.getByRole('button', { name: 'Fewer filters' }).click(); await m.waitForTimeout(300);
    console.log('1 columns: Email before', before, '| after hide + reload', after, '|', label, '| restored', restored, '| WO all filters kept open', filtersOpen, '| axe:', ax); }

  // 2-3 a fresh company: team leader, then contract bulk statuses
  { const stamp = Date.now(); const email = `owner+${stamp}@bulk.example`; const pw = 'Bulk-Status-2026';
    const t = (await (await post('/api/signup', { company: `Bulk Co ${stamp}`, name: 'Olive Owner', email, password: pw })).json()).token;
    const staff = (body) => put('/api/records/staff/' + body.id, body, t);
    const ok = (await staff({ id: 2, name: 'Theo Tech', group: 'Journeyman', skills: [], teamLeaderId: 1 })).status;
    const bad = (await staff({ id: 3, name: 'Una Unknown', group: 'Journeyman', skills: [], teamLeaderId: 99 })).status;
    const self = (await staff({ id: 2, name: 'Theo Tech', group: 'Journeyman', skills: [], teamLeaderId: 2 })).status;
    const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); p.on('dialog', (d) => d.accept());
    await signIn(p, email, pw);
    await p.goto(B + '/search?e=person&f.leader=1'); await p.waitForTimeout(2500);
    const found = (await p.locator('section#classic-results tbody tr td:nth-child(2)').allInnerTexts()).map((x) => x.trim()).join(',');
    await p.goto(B + '/admin'); await p.waitForTimeout(2500);
    const row = p.locator('tr').filter({ hasText: 'Theo Tech' }); await row.getByRole('button', { name: 'Edit' }).click(); await p.waitForTimeout(400);
    const shown = await p.getByLabel('Team leader').locator('option:checked').innerText();
    console.log('2 team leader: save', ok, '| unknown refused', bad, '| self refused', self, '| search by leader finds', found, '| editor shows', shown);

    // contract with two ready quotes (Draft, Pricing), one Sent quote, one Draft quote with a missing cost, and an approved invoice
    await put('/api/records/org/1', { id: 1, name: 'Strata Two', categories: ['Customer'] }, t);
    await put('/api/records/building/1', { id: 1, name: 'Bulk Tower', orgId: 1, address: '1 Test St' }, t);
    const d0 = await boot(); const tpl = d0.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, ...ct } = tpl; void _v; void rateLog; void businessUnit;
    const cs = (await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [] }, t)).status;
    const wt = d0.workOrders.find((w) => w.kind === 'WO');
    const mk = async (kind, quoteStatus, quotedMaterials = []) => (await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, kind, quoteStatus, contractId: 1001, orgId: 1, buildingId: 1, roles: [], history: [], time: [], materials: [], quotedMaterials, quotedTime: [], name: `R20 ${kind} ${quoteStatus ?? ''}` }, t)).json()).id;
    const q1 = await mk('QO', 'Draft'); const q2 = await mk('QO', 'Pricing'); const q3 = await mk('QO', 'Sent');
    const q4 = await mk('QO', 'Draft', [{ id: 1, name: 'Unpriced part', qty: 1, unitCost: 0, estimate: true }]);
    const w1 = await mk('WO');
    const it = d0.invoices.find((i) => i.status === 'Approved') ?? d0.invoices[0];
    const is = (await put('/api/invoices/1', { ...it, _v: undefined, id: 1, woId: w1, status: 'Approved', qboExportedAt: undefined }, t)).status;
    await p.goto(B + '/contracts/view?id=1001'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('tab', { name: /^Quotes/ }).first().click(); await p.waitForTimeout(500);
    const qa = p.getByRole('group', { name: 'Quote actions' });
    const sendLabel = (await qa.getByRole('button', { name: /Set quotes to Sent/ }).innerText()).trim();
    await qa.getByRole('button', { name: /Set quotes to Sent/ }).click(); await p.waitForTimeout(2500);
    const approveLabel = (await qa.getByRole('button', { name: /Set quotes to Approved/ }).innerText()).trim();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.getByRole('tab', { name: /^Invoices/ }).first().click(); await p.waitForTimeout(500);
    const ia = p.getByRole('group', { name: 'Invoice actions' }); const invLabel = (await ia.getByRole('button', { name: /Set approved invoices to Sent/ }).innerText()).trim();
    await ia.getByRole('button', { name: /Set approved invoices to Sent/ }).click(); await p.waitForTimeout(2500);
    const d = await boot(t); const qs = (id) => d.workOrders.find((w) => w.id === id)?.quoteStatus;
    console.log('3 setup: contract', cs, 'invoice', is, '|', sendLabel, '→', [q1, q2, q3, q4].map(qs).join(' '), '|', approveLabel, '| axe:', ax);
    console.log('  invoices:', invLabel, '→', d.invoices.find((i) => i.id === 1)?.status);
  }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
