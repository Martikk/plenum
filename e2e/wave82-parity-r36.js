// Parity release R36: labour / materials detail chosen and saved per invoice (M-492); statement PDF narrowed to a
// contract or picked invoices (M-509); who entered each time entry (M-158); note presets in the email composer
// (M-642); "Log follow-up" on a sent quote restarts the chase clock (M-127); axe.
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

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo', 'plenum-demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r36.example`; const pw = 'Detail-R36-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Detail Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async (tok = t) => (await fetch(API + '/api/bootstrap', { headers: H(tok) })).json();
  const today = ymd(new Date());
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true, invoiceDetail: false });
  await put('/api/contracts/1002', { ...ct, id: 1002, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true, invoiceDetail: false });
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  await put('/api/records/staff/52', { id: 52, kind: 'staff', name: 'Cora Clerk', initials: 'CC', group: 'Office', skills: [] });
  const me = (await boot()).people.find((x) => x.name === 'Olive Owner');
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString() };
  const m0 = { id: 1, type: 'Material', item: 'Filter 20x20', qty: 2, unitCost: 8, status: 'Office Received' };
  const w = await (await post('/api/work-orders', { ...base, customerRequest: 'No heat', time: [{ id: 1, personId: 50, date: today, hours: 2, type: 'Regular' }], materials: [m0] })).json();
  const w2 = await (await post('/api/work-orders', { ...base, contractId: 1002, customerRequest: 'Leak' })).json();
  await put('/api/invoices/1', { id: 1, woId: w.id, date: today, status: 'Draft', progress: true, lines: [{ kind: 'Progress', description: 'Deposit', amount: 100 }] });
  const badDetail = (await put('/api/invoices/1', { id: 1, woId: w.id, date: today, status: 'Draft', progress: true, detail: 'everything', lines: [{ kind: 'Progress', description: 'Deposit', amount: 100 }] })).status;
  await put('/api/invoices/2', { id: 2, woId: w.id, date: today, status: 'Sent', progress: true, lines: [{ kind: 'Progress', description: 'Stage 2', amount: 200 }] });
  await put('/api/invoices/3', { id: 3, woId: w2.id, date: today, status: 'Sent', progress: true, lines: [{ kind: 'Progress', description: 'Leak repair', amount: 300 }] });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 M-492: detail per invoice, saved; the print follows it
  { await p.goto(B + '/invoices?open=1'); await p.waitForTimeout(2500); await layout(p, 'Modern');
    const sel = p.getByLabel('Detail on the PDF'); const opts = await sel.locator('option').allInnerTexts();
    await sel.selectOption('labour'); await p.waitForTimeout(1500);
    const saved = (await boot()).invoices.find((i) => i.id === 1)?.detail; const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/print?doc=invoice&id=1'); await p.waitForTimeout(2500);
    const lab = await p.getByText('Detail · labour').count(); const mat = await p.getByText('Detail · materials').count();
    await p.goto(B + '/print?doc=invoice&id=1&detail=0'); await p.waitForTimeout(2000); const off = await p.getByText('Detail · labour').count();
    console.log('1 detail: options', opts.join(' / '), '| bad value refused', badDetail === 400 || badDetail === 403, '| saved', saved, '| print labour', lab, 'materials', mat, '| &detail=0 hides', off === 0, '| axe:', ax); }

  // 2 M-509: statement PDF for one contract / picked invoices
  { const pdf = async (q) => { const r = await fetch(API + `/api/pdf/statement/1${q}`, { headers: H(t) }); return [r.status, (r.headers.get('content-type') ?? '').split(';')[0], (await r.arrayBuffer()).byteLength > 500]; };
    console.log('2 statement pdf: all', (await pdf('')).join(' '), '| contract', (await pdf('?contract=1002')).join(' '), '| ids', (await pdf('?ids=2')).join(' ')); }

  // 3 M-158: who entered each time entry — stamped by the server, kept on later saves
  { const cEmail = `clerk+${stamp}@r36.example`; const tmp = 'Temp-Clerk-2026'; const cpw = 'Clerk-R36-2026';
    await post('/api/users', { email: cEmail, password: tmp, personId: 52, role: 'coordinator' });
    const ct0 = await login(cEmail, tmp); await post('/api/me/password', { current: tmp, next: cpw }, ct0); const ct2 = await login(cEmail, cpw);
    const cur = (await boot()).workOrders.find((x) => x.id === w.id);
    const r = await put('/api/work-orders/' + w.id, { ...cur, time: [{ ...cur.time[0], createdById: 52 }, { id: 2, personId: 50, date: today, hours: 1, type: 'Regular', createdById: 1 }] }, ct2);
    const tm = (await boot()).workOrders.find((x) => x.id === w.id).time;
    await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(2500); await layout(p, 'Modern');
    await p.getByRole('button', { name: /^Time\s*\d*$/ }).first().click(); await p.waitForTimeout(800);
    const head = (await p.locator('table thead tr').first().innerText()).replace(/\s+/g, ' ');
    const rows = (await p.locator('table tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + `/search?e=time&cols=id,createdBy`); await p.waitForTimeout(2200);
    const srows = (await p.locator('tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).sort();
    console.log('3 entered by: save', r.status, '| first kept', tm[0].createdById === me.id, '| second is the clerk', tm[1].createdById === 52, '| header', /Entered by/.test(head),
      '| rows', rows.some((x) => x.includes('Olive Owner')), rows.some((x) => x.includes('Cora Clerk')), '| search', srows.length, srows.some((x) => x.startsWith('1 Olive Owner')), srows.some((x) => x.startsWith('2 Cora Clerk')), '| axe:', ax); }

  // 4 M-642: note presets in the email composer
  { await put('/api/settings', { ...(await boot()).settings, noteTemplates: ['Tech on the way, about 30 min.', 'Parts ordered, we will book the return visit.'] });
    await p.goto(B + '/work-orders/view?id=' + w.id); await p.waitForTimeout(2500);
    await p.getByRole('button', { name: 'Email', exact: true }).click(); await p.waitForTimeout(800);
    const d = p.getByRole('dialog', { name: 'Send email' }); const g = d.getByRole('group', { name: 'Note presets' });
    const n = await g.getByRole('button').count();
    await g.getByRole('button', { name: /Parts ordered/ }).click(); await p.waitForTimeout(300);
    const body = await d.getByRole('textbox', { name: 'Message' }).inputValue();
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('4 presets in email: chips', n, '| appended', body.trimEnd().endsWith('Parts ordered, we will book the return visit.'), '| kept the draft', body.length > 50, '| axe:', ax);
    await p.keyboard.press('Escape'); }

  // 5 M-127: log a follow-up on a sent quote
  { const sentAt = new Date(Date.now() - 10 * 864e5).toISOString();
    const q = await (await post('/api/work-orders', { ...base, kind: 'QO', quoteStatus: 'Sent', quoteSentAt: sentAt, customerRequest: 'Replace RTU', validUntil: ymd(new Date(Date.now() + 30 * 864e5)) })).json();
    const before = (await p.goto(B + '/search?e=wo&f.followup=chase'), await p.waitForTimeout(2200), (await p.locator('span:has-text("result")').first().innerText()).trim());
    await p.goto(B + '/work-orders/view?id=' + q.id); await p.waitForTimeout(2500); await layout(p, 'Modern');
    p.once('dialog', (dl) => dl.accept('Phoned Dana, council decides next week'));
    await p.getByRole('button', { name: 'Log follow-up' }).click(); await p.waitForTimeout(1500);
    const shown = await p.getByText(/Followed up 1× · last .* by Olive Owner/).count();
    const ax = (await axe(p)).join(',') || 'clean';
    const saved = (await boot()).workOrders.find((x) => x.id === q.id);
    const after = (await p.goto(B + '/search?e=wo&f.followup=chase'), await p.waitForTimeout(2200), (await p.locator('span:has-text("result")').first().innerText()).trim());
    await p.goto(B + `/search?e=wo&f.ids=${q.id}&cols=id,followUps`); await p.waitForTimeout(2200);
    const hs = (await p.locator('thead th').allInnerTexts()).map((x) => x.trim()); const cells = await p.locator('tbody tr').first().locator('td').allInnerTexts();
    const col = `${hs.includes('Follow-ups')} ${cells[hs.indexOf('Follow-ups')]?.trim()}`;
    console.log('5 follow-up: chase before', before, '| shown', shown > 0, '| saved', saved.followUps?.length, saved.followUps?.[0]?.how, '| history', saved.history.some((h) => h.text === 'Quote follow-up: Phoned Dana, council decides next week'),
      '| chase after', after, '| column', col, '| axe:', ax); }

  await b.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
