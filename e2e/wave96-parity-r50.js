// Parity release R50: bell notifications read on one device are read on every device of the same login (M-650):
// GET/POST /api/me/seen, merge of what was read offline, concurrent marks don't lose ids, input validation, per login; axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r50.example`; const pw = 'Bell-R50-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Bell Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const req = (m) => (path, body, tok = t) => fetch(API + path, { method: m, headers: H(tok), body: body ? JSON.stringify(body) : undefined });
  const put = req('PUT'); const post = req('POST'); const get = (path, tok = t) => fetch(API + path, { headers: H(tok) });
  const boot = async () => (await get('/api/bootstrap')).json();
  const me = (await boot()).people.find((x) => x.name === 'Olive Owner');
  const today = ymd(new Date());
  for (const id of [1, 2, 3]) await put('/api/simple/tasks/' + id, { id, text: `Call the strata manager ${id}`, assigneeId: me.id, due: today, done: false, createdBy: 'Olive Owner', createdAt: new Date().toISOString() });

  const b = await chromium.launch();
  const device = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.on('pageerror', (e) => console.log('PE', e.message)); await signIn(p, email, pw); await p.goto(B + '/'); await p.waitForTimeout(2500); return p; };
  const bell = (p) => p.getByRole('button', { name: /^Notifications/ });
  const label = async (p) => (await bell(p).getAttribute('aria-label'));

  // 1 desk: three unread; open the first one
  const desk = await device(1400, 900);
  const before = await label(desk);
  await bell(desk).click(); await desk.waitForTimeout(500);
  const ax1 = (await axe(desk)).join(',') || 'clean';
  await desk.getByRole('link', { name: /Call the strata manager 1/ }).click(); await desk.waitForTimeout(1500);
  const serverAfterOne = (await (await get('/api/me/seen')).json()).seen;
  console.log('1 desk before:', before, '| server after opening one:', serverAfterOne.join(','), '| axe:', ax1);

  // 2 phone (a different browser) shows the same count; mark all read there, desk agrees after reload
  const phone = await device(390, 844);
  const phoneBefore = await label(phone);
  await bell(phone).click(); await phone.waitForTimeout(400); await phone.getByRole('button', { name: 'Mark all read' }).click(); await phone.waitForTimeout(1500);
  const phoneAfter = await label(phone);
  await desk.goto(B + '/'); await desk.waitForTimeout(2500);
  console.log('2 phone before:', phoneBefore, '| phone after mark all:', phoneAfter, '| desk after reload:', await label(desk));

  // 3 read offline in this browser before the server knew: sent up on next load
  await put('/api/simple/tasks/4', { id: 4, text: 'Order the boiler pump', assigneeId: me.id, due: today, done: false, createdBy: 'Olive Owner', createdAt: new Date().toISOString() });
  await desk.evaluate((d) => { const k = 'plenum-seen'; const s = JSON.parse(localStorage.getItem(k) ?? '[]'); s.push(`t4-${d}`); localStorage.setItem(k, JSON.stringify(s)); }, today);
  await desk.goto(B + '/'); await desk.waitForTimeout(2500);
  const up = (await (await get('/api/me/seen')).json()).seen.includes(`t4-${today}`);
  await phone.goto(B + '/'); await phone.waitForTimeout(2500);
  console.log('3 offline read sent up:', up, '| phone:', await label(phone));

  // 4 API: concurrent marks keep both, duplicates collapse, bad input refused, another login has its own list
  await Promise.all([post('/api/me/seen', { ids: ['x-a', 'x-b'] }), post('/api/me/seen', { ids: ['x-c', 'x-a'] })]);
  const all = (await (await get('/api/me/seen')).json()).seen;
  const bad = [await post('/api/me/seen', { ids: [] }), await post('/api/me/seen', { ids: ['has space'] }), await post('/api/me/seen', { ids: Array.from({ length: 101 }, (_, i) => 'n' + i) }), await post('/api/me/seen', { ids: 'x' })].map((r) => r.status);
  const many = await post('/api/me/seen', { ids: Array.from({ length: 100 }, (_, i) => 'bulk' + i) });
  for (let k = 1; k < 6; k++) await post('/api/me/seen', { ids: Array.from({ length: 100 }, (_, i) => `bulk${k}-${i}`) });
  const capped = (await (await get('/api/me/seen')).json()).seen;
  const demo = await login('dispatch@plenum.demo', 'plenum-demo');
  const other = (await (await get('/api/me/seen', demo)).json()).seen.includes('x-a');
  console.log('4 concurrent:', ['x-a', 'x-b', 'x-c'].every((x) => all.includes(x)), '| no duplicates:', all.length === new Set(all).size, '| bad:', bad.join('/'), '| 100 ok:', many.status, '| capped:', capped.length, 'newest kept', capped.includes('bulk5-99'), 'oldest dropped', !capped.includes(`t1-${today}`), '| other login sees it:', other);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
