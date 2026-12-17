// Release R54 (M-075, M-672): GP% threshold per contract type. A new company starts at 40% with installations at 25%;
// Settings has the per-type fields; the work order shows the threshold of its own contract type; the demo keeps its
// general threshold; axe.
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
  const demoTok = await login('manager@plenum.demo', 'plenum-demo');
  const demo = await (await fetch(API + '/api/bootstrap', { headers: H(demoTok) })).json();
  const stamp = Date.now(); const email = `owner+${stamp}@r54.example`; const pw = 'Margin-R54-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Margin Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST');
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const s0 = (await boot()).settings;
  console.log('1 new company:', s0.marginThreshold, JSON.stringify(s0.marginThresholds), '| demo:', demo.settings.marginThreshold, JSON.stringify(demo.settings.marginThresholds ?? null));
  const bad = await put('/api/settings', { ...s0, marginThresholds: { Repairs: 0.3 } });
  const bad2 = await put('/api/settings', { ...s0, marginThresholds: { Installation: 3 } });
  console.log('2 refused:', bad.status, (await bad.json()).error, '|', bad2.status);

  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  const src = demo.contracts.find((c) => c.id === 1001); const { _v, rateLog, businessUnit, watchers, createdAt, ...ct } = src; void _v; void rateLog; void businessUnit; void watchers; void createdAt;
  const mk = (id, type) => put('/api/contracts/' + id, { ...ct, id, type, name: `${type} ${id}`, orgId: 1, coOrgId: undefined, buildingIds: [1], ratesTemplate: false, defaultRolePersonIds: [], active: true });
  await mk(1001, 'Installation'); await mk(1002, 'Maintenance'); await mk(1003, 'Service');
  const wt = demo.workOrders.find((w) => w.kind === 'WO');
  const base = { ...wt, id: undefined, _v: undefined, quoteId: undefined, roles: [], history: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], equipmentIds: [], createdAt: new Date().toISOString(), orgId: 1, buildingId: 1 };
  const ids = [];
  for (const c of [1001, 1002, 1003]) ids.push((await (await post('/api/work-orders', { ...base, contractId: c, customerRequest: 'Job on ' + c })).json()).id);

  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);
  const thr = async (id) => { await p.goto(B + '/work-orders/view?id=' + id); await p.waitForTimeout(2500); return ((await p.locator('main').innerText()).match(/threshold (\d+)%/) ?? ['', '-'])[1]; };
  console.log('3 work order threshold — installation / maintenance / service:', await thr(ids[0]), '/', await thr(ids[1]), '/', await thr(ids[2]));

  await p.goto(B + '/settings'); await p.waitForTimeout(2500);
  const inst = p.getByLabel('GP% threshold — installation contracts'); const maint = p.getByLabel('GP% threshold — maintenance contracts');
  const ax = (await axe(p)).join(',') || 'clean';
  console.log('4 settings fields:', await p.getByLabel('GP% alert threshold').inputValue(), '/', await inst.inputValue(), '/', JSON.stringify(await maint.inputValue()), 'placeholder', await maint.getAttribute('placeholder'), '| axe:', ax);
  await maint.fill('35'); await inst.fill('');
  await p.getByRole('button', { name: 'Save settings' }).click(); await p.waitForTimeout(2500);
  const s1 = (await boot()).settings;
  console.log('5 saved:', s1.marginThreshold, JSON.stringify(s1.marginThresholds), '| company kept:', s1.company?.name === `Margin Co ${stamp}`);
  console.log('6 work order threshold — installation / maintenance / service:', await thr(ids[0]), '/', await thr(ids[1]), '/', await thr(ids[2]));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
