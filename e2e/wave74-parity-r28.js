// Parity release R28: invoices paid by credit card — payment date, off statements/balances, QuickBooks card-payments file
// (M-491); WIP and WIP with PST (M-511); project description templates (M-583); role alerts "when reached" with picked
// recipients incl. customer contacts (M-628); axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };
const count = async (p, u) => { await p.goto(B + u); await p.waitForTimeout(2200); const t = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

(async () => {
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r28.example`; const pw = 'Card-R28-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Card Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  { const src = demo.contracts.find((c) => c.id === 1005); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
    await put('/api/contracts/1001', { ...ct, id: 1001, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [] }); }
  await put('/api/records/staff/50', { id: 50, kind: 'staff', name: 'Theo Tech', initials: 'TT', group: 'Journeyman', skills: [], email: 'theo@mock.example' });
  await put('/api/records/contact/60', { id: 60, kind: 'contact', name: 'Carla Client', orgId: 1, email: 'carla@mock.example' });
  const wt = demo.workOrders.find((w) => w.kind === 'WO' && w.roles.length);
  const role = { ...wt.roles[0], id: 1, type: 'Primary Tech', personId: 50, status: 'Assigned' };
  const today = new Date().toISOString().slice(0, 10);
  const mk = async (extra = {}) => (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, quoteId: undefined, orgId: 1, buildingId: 1, contractId: 1001, roles: [role], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], customerRequest: 'Job', createdAt: new Date().toISOString(), ...extra })).json();
  const w1 = await mk(); const w2 = await mk();
  const inv = (id, woId, extra = {}) => put('/api/invoices/' + id, { id, woId, date: today, status: 'Sent', progress: false, lines: [{ kind: 'Labour', description: 'Service call', amount: 200 }], ...extra });
  await inv(1, w1.id, { paidByCard: true, cardPaidOn: today }); await inv(2, w2.id);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 Card payments
  { const i2 = (await boot()).invoices.find((i) => i.id === 2); const badDate = (await put('/api/invoices/2', { ...i2, paidByCard: true, cardPaidOn: 'tomorrow' })).status;
    await p.goto(B + '/print?doc=statement&org=1'); await p.waitForTimeout(2500);
    const st = await p.locator('table').first().innerText();
    const dls = []; p.on('download', (d) => dls.push(d));
    await p.goto(B + '/invoices'); await p.waitForTimeout(2500);
    { const qb = p.getByRole('button', { name: /^QuickBooks Online \(/ }); if (await qb.count()) { await qb.click(); await p.waitForTimeout(300); } }
    await p.getByRole('button', { name: /^Export \d+ invoice/ }).click(); await p.waitForTimeout(2500);
    const names = dls.map((d) => d.suggestedFilename().replace(/-\d{4}-\d{2}-\d{2}\.csv$/, ''));
    const pay = dls.find((d) => /card-payments/.test(d.suggestedFilename()));
    const csv = pay ? fs.readFileSync(await pay.path(), 'utf8') : '';
    const lines = csv.trim().split(/\r?\n/);
    const invCsv = dls.find((d) => /qbo-invoices/.test(d.suggestedFilename())); const ic = invCsv ? fs.readFileSync(await invCsv.path(), 'utf8') : '';
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('1 card: statement lists #2 only', /#2\b/.test(st) && !/#1\b/.test(st), '| files', names.sort().join(','), '| payment rows', lines.length - 1, '| row', /"?1"?,"?210\.00"?/.test(lines[1] ?? '') && /Credit Card/.test(lines[1] ?? '') && /Undeposited Funds/.test(lines[1] ?? ''), '| invoice memo', /Paid by credit card/.test(ic), '| bad date', badDate, '| axe:', ax); }

  // 2 WIP and WIP with PST
  { const tm = { id: 1, personId: 50, date: today, hours: 2, type: 'Regular' }; const mat = { id: 1, item: 'Contactor', qty: 1, unitCost: 100, type: 'Material' };
    const w3 = await mk({ time: [tm], materials: [mat] });
    await p.goto(B + `/search?e=wo&f.id=${w3.id}&cols=id,wipnet,wip`); await p.waitForTimeout(2500);
    const heads = (await p.locator('thead th').allInnerTexts()).map((x) => x.trim());
    await p.goto(B + '/work-orders/view?id=' + w3.id); await p.waitForTimeout(2500); await layout(p, 'Classic');
    const fees = p.getByRole('tab', { name: /^Fees/ }).or(p.getByRole('button', { name: /^Fees/ })); if (await fees.count()) { await fees.first().click(); await p.waitForTimeout(800); }
    const body = await p.locator('main').innerText();
    const wip = body.match(/WIP:?\s+\$?([\d,.]+)/); const wipPst = body.match(/WIP with PST:?\s+\$?([\d,.]+)/);
    console.log('2 WIP columns:', heads.includes('WIP') && heads.includes('WIP with PST'), '| fees WIP < WIP with PST:', !!wip && !!wipPst && Number(wip[1].replace(/,/g, '')) < Number(wipPst[1].replace(/,/g, '')), '| PST difference $7:', wip && wipPst ? (Number(wipPst[1].replace(/,/g, '')) - Number(wip[1].replace(/,/g, ''))).toFixed(2) : '-'); }

  // 3 Project description template
  { const tp = (await post('/api/simple/doctemplates/1', {})).status; void tp;
    const ok = (await put('/api/simple/doctemplates/1', { id: 1, name: 'Retrofit scope', doc: 'project', slot: 'scope', body: 'Retrofit for {customer} — prepared {date} by {company}.', updatedAt: new Date().toISOString(), updatedBy: 'x' })).status;
    await p.goto(B + '/projects'); await p.waitForTimeout(1500);
    await p.goto(B + '/projects?new=1'); await p.waitForTimeout(2500);
    if (!(await p.getByLabel('Use template').count())) { const nb = p.getByRole('button', { name: /New project/ }); if (await nb.count()) { await nb.first().click(); await p.waitForTimeout(800); } }
    await p.getByLabel('Name').first().fill('Roof retrofit');
    await p.getByLabel('Customer').selectOption({ label: 'Harbour Strata' }).catch(() => {});
    await p.getByLabel('Use template').selectOption({ label: 'Retrofit scope' }); await p.waitForTimeout(400);
    const desc = await p.getByLabel('Description').inputValue();
    const ax = (await axe(p)).join(',') || 'clean';
    console.log('3 template saved', ok, '| description filled:', /^Retrofit for Harbour Strata — prepared .+ by Card Co \d+\.$/.test(desc), '| axe:', ax); }

  // 4 Role alert when reached, to the assignee and a customer contact
  { await p.goto(B + '/work-orders/view?id=' + w1.id); await p.waitForTimeout(2500); await layout(p, 'Modern');
    const roles = p.getByRole('button', { name: /^Roles/ }); if (await roles.count()) { await roles.first().click(); await p.waitForTimeout(600); }
    await p.getByRole('button', { name: 'Add alert for Primary Tech' }).click();
    await p.getByLabel('Alert mode').selectOption('reached'); await p.getByLabel('Alert status').selectOption('Complete');
    await p.getByLabel('Add alert recipient').selectOption('0'); await p.getByLabel('Add alert recipient').selectOption({ label: 'Carla Client (customer)' });
    const ax = (await axe(p)).join(',') || 'clean';
    await p.getByRole('button', { name: 'Set', exact: true }).click(); await p.waitForTimeout(2500);
    const shown = await p.getByText(/Alert when Complete · to Assignee, Carla Client/).count();
    const ra = (await boot()).workOrders.find((w) => w.id === w1.id).roles[0].remindIfNotStatus;
    const bad = (await put('/api/work-orders/' + w2.id, { ...(await boot()).workOrders.find((w) => w.id === w2.id), roles: [{ ...role, remindIfNotStatus: { status: 'Complete', by: '', when: 'sometime' } }] })).status;
    console.log('4 role alert:', JSON.stringify(ra), '| shown', shown > 0, '| bad mode rejected', bad, '| axe:', ax); }

  await b.close();
})();
