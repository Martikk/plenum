// Parity release R18 (P3 buildings, equipment, purchasing): server-stamped created date on buildings and equipment
// (kept on update) and the Created date filter; material lines stamped on add, material search by contract ID,
// business unit, contract service, internal note and created date with the new columns; parts counter on lists;
// building AI summary endpoint gated; axe.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const login = async (email) => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'plenum-demo' }) })).json()).token;
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const today = () => new Date().toISOString().slice(0, 10);

(async () => {
  const tok = await login('manager@plenum.demo');
  const boot = async (t = tok) => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const put = (path, body, t = tok) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body, t = tok) => fetch(API + path, { method: 'POST', headers: H(t), body: JSON.stringify(body) });

  // 1 created date: a fresh company (so the demo data stays as it is) adds a building and a unit; an update keeps the stamp
  { const stamp = Date.now();
    const nc = await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Created Date Co ${stamp}`, name: 'Owner', email: `owner+${stamp}@created.example`, password: 'Created-Date-2026' }) })).json();
    const t = nc.token;
    await put('/api/records/org/1', { id: 1, name: 'Strata One', categories: ['Customer'] }, t);
    const bRes = await (await put('/api/records/building/1', { id: 1, name: 'Tower A', address: '1 Main St', city: 'Vancouver', orgId: 1 }, t)).json();
    const eRes = await (await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Boiler', tag: 'B-1' }, t)).json();
    await new Promise((r) => setTimeout(r, 1100));
    const bUpd = await (await put('/api/records/building/1', { ...bRes, createdAt: '2001-01-01T00:00:00.000Z', name: 'Tower A (renamed)' }, t)).json();
    const d = await boot(t);
    console.log('1 created: building stamped', !!bRes.createdAt && bRes.createdAt.slice(0, 10) === today(), '| unit stamped', !!eRes.createdAt, '| kept on update (client value ignored):', bUpd.createdAt === bRes.createdAt,
      '| in bootstrap:', d.buildings[0].createdAt === bRes.createdAt, d.equipment[0].createdAt === eRes.createdAt);
    const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await p.goto(B + '/login'); await p.waitForTimeout(1000); await p.fill('input[type=email]', `owner+${stamp}@created.example`); await p.fill('input[type=password]', 'Created-Date-2026'); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000);
    const n = async (u) => { await p.goto(B + u); await p.waitForTimeout(2000); const txt = (await p.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((txt.match(/of (\d+)\)/) ?? txt.match(/^(\d+) result/) ?? [0, -1])[1]); };
    console.log('  search: buildings created today', await n(`/search?e=building&f.created.from=${today()}`), '| before 2020', await n('/search?e=building&f.created.to=2019-12-31'), '| units created today', await n(`/search?e=equipment&f.created.from=${today()}`));
    await b.close(); }

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const m = await ctx.newPage(); m.on('pageerror', (e) => console.log('PE', e.message)); m.on('dialog', (d) => d.accept());
  await m.goto(B + '/login'); await m.waitForTimeout(1200); await m.fill('input[type=email]', 'manager@plenum.demo'); await m.fill('input[type=password]', 'plenum-demo'); await m.click('button:has-text("Sign in")'); await m.waitForTimeout(2500);
  const count = async (u) => { await m.goto(B + u); await m.waitForTimeout(2200); const t = (await m.locator('span:has-text("result"), :text("Search Results")').first().innerText()).trim(); return Number((t.match(/of (\d+)\)/) ?? t.match(/^(\d+) result/) ?? [0, -1])[1]); };

  // 2 a copied material line is stamped; material search by created date, contract ID, business unit, service, note
  const d = await boot();
  const w = d.workOrders.find((x) => x.kind === 'WO' && !x.closed && !x.voided && x.materials.length && !d.invoices.some((i) => i.woId === x.id) && !x.materials.some((mm) => mm.createdAt));
  const k = d.contracts.find((c) => c.id === w.contractId);
  await m.goto(B + '/work-orders/view?id=' + w.id); await m.waitForTimeout(2500);
  await m.getByRole('button', { name: 'Modern', exact: true }).click().catch(() => {}); await m.getByText(/^Materials\s*\d*$/).first().click(); await m.waitForTimeout(800);
  await m.getByRole('button', { name: `Copy ${w.materials[0].item}` }).first().click(); await m.waitForTimeout(2500);
  const w2 = (await boot()).workOrders.find((x) => x.id === w.id); const added = w2.materials.find((mm) => !w.materials.some((o) => o.id === mm.id));
  const created = await count(`/search?e=material&f.created.from=${today()}`);
  const cols = ['Note', 'Sell (ext.)', 'Supp. inv. date', 'Reconciled', 'Created'];
  const byContract = await count(`/search?e=material&f.contractIds=${k.id}`);
  const byBu = k.businessUnit ? await count(`/search?e=material&f.bu=${encodeURIComponent(k.businessUnit)}`) : 1;
  const bySvc = await count(`/search?e=material&f.service=${encodeURIComponent(k.serviceType)}`);
  const noteNone = await count('/search?e=material&f.note=zzzz-no-such-note');
  console.log('2 material: copy stamped', !!added && !!added.createdAt, '| created today >= 1', created >= 1, '| contract', byContract > 0, '| business unit', byBu > 0, '| service', bySvc > 0, '| note none', noteNone,
    '| axe:', (await axe(m)).join(',') || 'clean');
  // remove the copy again
  await put('/api/work-orders/' + w.id, { ...w2, materials: w2.materials.filter((mm) => mm.id !== added.id) });
  const left = (await boot()).workOrders.find((x) => x.id === w.id).materials.length;
  console.log('  cleaned up:', left === w.materials.length);

  // 3 column picker offers the new material columns
  await m.goto(B + '/search?e=material'); await m.waitForTimeout(2200);
  const html = await m.content();
  console.log('3 material columns known:', cols.filter((c) => html.includes(`>${c}<`) || html.includes(`"${c}"`)).length > 0);

  // 4 parts counter on the work order list
  await m.goto(B + '/work-orders'); await m.waitForTimeout(2500);
  const pc = m.locator('[aria-label^="Parts:"]');
  console.log('4 parts counter on WO list:', await pc.count() > 0, /^Parts \d+\/\d+\/\d+$/.test((await pc.first().innerText().catch(() => '')).trim()), '| axe:', (await axe(m)).join(',') || 'clean');

  // 5 building AI summary endpoint: gated when the assistant is off; techs can't summarize quotes
  const ttok = await login('tech@plenum.demo');
  const r1 = await post('/api/ai/building/101', { mode: 'work' }); const r2 = await post('/api/ai/building/101', { mode: 'quotes' }, ttok);
  console.log('5 building AI:', r1.status, r2.status);

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
