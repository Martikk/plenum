// Parity release R22: follow buildings, organizations and contracts (M-631) — Watch on the classic cards, the server
// endpoint (own id only, office only), the bell for new work and notes, the Watch digest setting; axe. Fresh company.
const { chromium } = require('playwright');
const fs = require('fs');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const B = 'http://localhost:3000'; const API = 'http://localhost:4000';
const axe = async (p) => { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => v.id)); };
const H = (t) => ({ authorization: 'Bearer ' + t, 'content-type': 'application/json' });
const login = async (email, pw = 'plenum-demo') => (await (await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).json()).token;
const signIn = async (p, email, pw) => { await p.goto(B + '/login'); await p.waitForTimeout(1200); await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.click('button:has-text("Sign in")'); await p.waitForTimeout(3000); };
const layout = async (p, l) => { const g = p.getByRole('group', { name: 'Page layout' }); const btn = (await g.count()) ? g.getByRole('button', { name: l }) : p.getByRole('button', { name: l === 'Classic' ? 'Classic (GPP)' : l, exact: true }); if (await btn.count()) { await btn.first().click(); await p.waitForTimeout(600); } };

(async () => {
  const stamp = Date.now(); const email = `owner+${stamp}@watch.example`; const pw = 'Watch-This-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Watch Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const post = (path, body, tk = t) => fetch(API + path, { method: 'POST', headers: H(tk), body: JSON.stringify(body) });
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St' });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PE', e.message));
  await signIn(p, email, pw);

  // 1 Watch on the building card (Classic), server keeps it; the org card too
  { await p.goto(B + '/buildings?id=1'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('button', { name: /^Watch/ }).first().click(); await p.waitForTimeout(2000);
    const pressed = await p.getByRole('button', { name: /^Unwatch/ }).first().getAttribute('aria-pressed');
    const ax = (await axe(p)).join(',') || 'clean';
    await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(2500); await layout(p, 'Classic');
    await p.getByRole('button', { name: /^Watch/ }).first().click(); await p.waitForTimeout(2000);
    let d = await boot(); for (let i = 0; i < 10 && !(d.buildings.find((x) => x.id === 1).watchers?.length && d.orgs.find((x) => x.id === 1).watchers?.length); i++) { await p.waitForTimeout(1000); d = await boot(); }
    console.log('1 watch: building', JSON.stringify(d.buildings.find((x) => x.id === 1).watchers), pressed, '| org', JSON.stringify(d.orgs.find((x) => x.id === 1).watchers), '| axe:', ax); }

  // 2 the endpoint: only the caller's own id; a tech can't; unknown kinds 404
  { const tech = await login('tech@plenum.demo');
    const techRes = (await post('/api/watch/building/1', { on: true }, tech)).status;
    const bad = (await post('/api/watch/invoice/1', { on: true })).status;
    const off = await (await post('/api/watch/org/1', { on: false })).json();
    console.log('2 endpoint: tech refused', techRes, '| unknown kind', bad, '| org unwatched', JSON.stringify(off.watchers)); }

  // 3 the bell: a new work order on the watched building, and someone's note on it
  { const d0 = await (await fetch(API + '/api/bootstrap', { headers: H(await login('manager@plenum.demo')) })).json(); const wt = d0.workOrders.find((w) => w.kind === 'WO');
    const wo = await (await post('/api/work-orders', { ...wt, id: undefined, _v: undefined, orgId: 1, buildingId: 1, contractId: 0, roles: [], time: [], materials: [], quotedMaterials: [], quotedTime: [], watchers: [], customerRequest: 'Lobby door closer broken', createdAt: new Date().toISOString(),
      history: [{ id: 5, at: new Date().toISOString(), by: 'Dana Dispatcher', kind: 'Note', text: 'Concierge has the key' }] })).json();
    await p.goto(B + '/'); await p.waitForTimeout(3000);
    await p.getByRole('button', { name: /^Notifications/ }).click(); await p.waitForTimeout(600);
    const newWo = await p.getByText(new RegExp(`Watching Harbour Tower: new work order #${wo.id}`)).count();
    const note = await p.getByText(/Watching Harbour Tower: note on #\d+: Concierge has the key/).count();
    console.log('3 bell: new work order', newWo, '| note', note); }

  // 4 the Watch digest setting
  { await p.goto(B + '/settings'); await p.waitForTimeout(2500);
    const sec = p.locator('section').filter({ has: p.getByRole('heading', { name: 'Automatic emails' }) });
    await sec.getByLabel(/Watch digest/).check(); await p.waitForTimeout(2000);
    const on = (await boot()).settings.autoEmail?.watchDigest;
    await sec.getByLabel(/Watch digest/).uncheck(); await p.waitForTimeout(1500);
    console.log('4 digest setting saved', on, '| off again', !(await boot()).settings.autoEmail?.watchDigest); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
