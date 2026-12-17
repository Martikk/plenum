// Parity release R46: the price book import also takes GPP filter definitions and belts — size or belt code, media
// and a cost override that wins over cost — into the equipment catalog (M-372); axe.
const path = require('path'); const os = require('os');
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
  const stamp = Date.now(); const email = `owner+${stamp}@r46.example`; const pw = 'Filters-R46-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Filter Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp46-'));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);

  // 1 import filter definitions and a belt
  { await p.goto(B + '/import'); await p.waitForTimeout(1500); await p.getByRole('button', { name: /Price book/ }).first().click(); await p.waitForTimeout(400);
    const hint = await p.getByText(/Filter Definitions/).count();
    const f = path.join(dir, 'filters.csv'); fs.writeFileSync(f, 'ID,Description,Cost,Cost Override,Filter Size,Media,Catalog\n9301,Pleated 20x25x2,9.40,,20 x 25 x 2,MERV 8,\n9302,Pleated 16x20x1,5.10,4.75,16X20X1,MERV 11,\n9303,Belt A42,12.00,,a42,,\n9304,Odd,1.00,,,,widget\n');
    await p.locator('input[type=file]').setInputFiles(f); await p.waitForTimeout(900);
    const ready = (await p.getByText(/ready \(/).innerText()).trim(); const skipped = (await p.getByText(/row\(s\) skipped/).innerText()).trim();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.getByRole('button', { name: /^Import 3$/ }).click(); await p.waitForTimeout(2500);
    const pb = (await boot()).priceBook.filter((x) => x.id >= 9301 && x.id <= 9304).sort((a, z) => a.id - z.id).map((x) => `${x.id}:${x.category ?? '-'}/${x.size ?? '-'}/${x.filterType ?? '-'}/${x.unitCost}`);
    console.log('1 import: hint', hint > 0, '|', ready, '|', skipped, '| saved', pb.join(' '), '| axe:', ax); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
