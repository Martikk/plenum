// Parity release R41: Files & notes on records lists what each save changed, field by field (M-694); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r41.example`; const pw = 'Changes-R41-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Change Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (path, body) => fetch(API + path, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const org = { id: 1, name: 'Harbour Strata', categories: ['Customer'], phone: '604-555-0100', city: 'Burnaby' };
  const s0 = (await put('/api/records/org/1', org)).status;
  const s1 = (await put('/api/records/org/1', { ...org, phone: '604-555-0199', categories: ['Customer', 'Strata'] })).status;
  const s2 = (await put('/api/records/org/1', { ...org, phone: '604-555-0199', categories: ['Customer', 'Strata'], city: 'Vancouver', shortName: 'Harbour' })).status;
  await put('/api/records/building/1', { id: 1, name: 'Harbour Tower', orgId: 1, address: '9 Quay St', city: 'Vancouver' });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', serial: 'SN-1' });
  await put('/api/records/equipment/1', { id: 1, buildingId: 1, type: 'Rooftop unit', tag: 'RTU-1', serial: 'SN-1A', warrantyUntil: '2028-06-30', filterItems: [{ size: '20x25x2', qty: 2 }] });

  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const lists = async () => { const sec = p.getByRole('region', { name: 'Files & notes' }).first(); await sec.waitFor({ timeout: 8000 }).catch(() => {});
    const latest = sec.getByRole('list', { name: 'Changes in the current version' }); const v = sec.getByRole('list', { name: /^Changes in version/ });
    const out = { latest: (await latest.count()) ? (await latest.locator('li').allInnerTexts()).join('; ') : 'none', versions: [] };
    for (let i = 0; i < await v.count(); i++) out.versions.push((await v.nth(i).getAttribute('aria-label')).replace('Changes in ', '') + ': ' + (await v.nth(i).locator('li').allInnerTexts()).join('; '));
    out.rows = await sec.getByText(/^Record changed \(version \d+\)/).count(); return out; };

  // 1 organization: three saves → latest change, the middle save's changes, the first save has nothing to compare
  { await p.goto(B + '/orgs?id=1'); await p.waitForTimeout(3000); const r = await lists();
    console.log('1 org: saves', s0, s1, s2, '| change rows', r.rows, '| latest:', r.latest, '|', r.versions.join(' | ') || 'no version diffs', '| axe:', (await axe(p)).join(',') || 'clean'); }

  // 2 unit: serial, warranty and filters
  { await p.goto(B + '/equipment?id=1'); await p.waitForTimeout(3000); const r = await lists();
    console.log('2 unit: change rows', r.rows, '| latest:', r.latest, '|', r.versions.join(' | ') || 'no version diffs', '| axe:', (await axe(p)).join(',') || 'clean'); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
