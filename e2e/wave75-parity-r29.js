// Parity release R29: KPI history adds 30-day revenue, billable hours, productivity, unsent quotes over 7 days, service WIP and
// pending PM proposals (M-556); assistant drafts a quote's customer scope — office only (M-600); Ctrl Alt O copies the open
// record, Ctrl Alt S saves the Advanced search (M-037); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r29.example`; const pw = 'Kpi-R29-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Kpi Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body, tok = t) => fetch(API + path, { method: 'PUT', headers: H(tok), body: JSON.stringify(body) });
  const post = (path, body, tok = t) => fetch(API + path, { method: 'POST', headers: H(tok), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [] });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const today = new Date().toISOString().slice(0, 10); const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' };
  const mk = async (extra = {}) => (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Job', createdAt: new Date().toISOString(), billType: 'Billable', ...extra })).json();
  const tm = (h) => [{ id: 1, personId: 50, date: today, hours: h, type: 'Regular' }];
  const w1 = await mk({ time: tm(3) }); await mk({ time: tm(1), billType: 'Non-billable' });
  await put('/api/invoices/1', { id: 1, woId: w1.id, date: today, status: 'Sent', progress: false, lines: [{ kind: 'Labour', description: 'Service call', amount: 250 }] });
  await mk({ kind: 'QO', quoteStatus: 'Draft', roles: [], quotedSellOverride: 800, customerRequest: 'Old draft', createdAt: ago(10) });
  await mk({ kind: 'QO', quoteStatus: 'Draft', roles: [], quotedSellOverride: 300, customerRequest: 'New draft' });
  const pm = await mk({ kind: 'QO', quoteStatus: 'Sent', roles: [], quoteSentAt: ago(1), customerRequest: 'PM proposal', pmProposal: { months: [3, 9], hours: 2, pricePerVisit: 300 } });

  // 1 KPI values (server snapshot) and the KPI history tab
  { const rows = await (await fetch(API + '/api/kpis', { headers: H(t) })).json(); const v = (k) => rows.filter((r) => r.kpi === k && r.day === today).map((r) => r.value)[0];
    const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    p.on('pageerror', (e) => console.log('PE', e.message));
    await signIn(p, email, pw);
    await p.goto(B + '/reports?tab=kpi'); await p.waitForTimeout(1500);
    const tab = p.getByRole('tab', { name: 'KPI history' }).or(p.getByRole('button', { name: 'KPI history' })); if (await tab.count()) { await tab.first().click(); await p.waitForTimeout(2500); }
    const labels = ['30-day invoiced revenue', '30-day billable hours', '30-day productivity', 'Unsent quotes over 7 days ($)', 'Service WIP ($)', 'Pending PM proposals'];
    const shown = []; for (const l of labels) shown.push(await p.getByText(l, { exact: true }).count() > 0);
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('1 KPIs: revenue', v('revenue30'), '| billable h', v('billableHours30'), '| productivity', v('productivity30'), '| unsent >7d', v('unsentQuotes7'), '| service WIP > 0', v('wipService') > 0, '| pending proposals', v('pendingProposals'), '| tiles shown', shown.every(Boolean), '| axe:', ax);

    // 2 Quote scope draft: office only; the AI isn't configured here, so the office gets the set-up message
    { const tech = await login('tech@plenum.demo'); const dq = demo.workOrders.find((w) => w.kind === 'QO');
      const techR = await post(`/api/ai/wo/${dq.id}`, { task: 'draft-scope' }, tech); const techMsg = (await techR.json()).error;
      const bad = (await post(`/api/ai/wo/${pm.id}`, { task: 'rewrite-all' })).status;
      const offR = await post(`/api/ai/wo/${pm.id}`, { task: 'draft-scope' }); const offMsg = (await offR.json()).error;
      console.log('2 scope draft: tech', techR.status, techMsg, '| unknown task', bad, '| office', offR.status, /isn't set up|turned off/.test(offMsg ?? '')); }

    // 3 Shortcuts: Ctrl Alt O on a project copies it; Ctrl Alt S saves the Advanced search
    { await put('/api/simple/projects/1', { id: 1, name: 'Roof retrofit', status: 'Active', woIds: [], wiki: '', milestones: [] });
      await p.goto(B + '/projects?id=1'); await p.waitForTimeout(2500);
      await p.keyboard.press('Control+Alt+KeyO'); await p.waitForTimeout(2500);
      const projects = (await boot()).projects.length;
      await p.goto(B + '/search?e=wo&f.status=Assigned'); await p.waitForTimeout(2500);
      p.once('dialog', (d) => d.accept('Assigned jobs')); p.on('dialog', (d) => { if (d.type() === 'confirm') d.dismiss(); });
      await p.locator('main').click({ position: { x: 5, y: 5 } }).catch(() => {});
      await p.keyboard.press('Control+Alt+KeyS'); await p.waitForTimeout(2500);
      const saved = (await boot()).savedSearches;
      await p.keyboard.press('?'); await p.waitForTimeout(400);
      const help = await p.getByRole('dialog', { name: 'Keyboard shortcuts' }).innerText().catch(() => '');
      console.log('3 shortcuts: project copied', projects === 2, '| search saved', Array.isArray(saved) ? saved.some((x) => x.name === 'Assigned jobs') : JSON.stringify(saved).slice(0, 80), '| listed', /Ctrl Alt O/.test(help) && /Ctrl Alt S/.test(help)); }
    await b.close(); }
})();
