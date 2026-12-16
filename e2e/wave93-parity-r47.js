// Parity release R47: GPP projects import, statuses mapped (Draft → Planning, Started → Active, Hold → On hold,
// Complete / Closed → Done) with customer, dates, description, parent and budget; a second import keeps the
// project's work orders, milestones and wiki (M-578 / M-585); axe.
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
  const stamp = Date.now(); const email = `owner+${stamp}@r47.example`; const pw = 'Projects-R47-2026';
  const t = (await (await fetch(API + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ company: `Project Co ${stamp}`, name: 'Olive Owner', email, password: pw }) })).json()).token;
  const put = (pth, body) => fetch(API + pth, { method: 'PUT', headers: H(t), body: JSON.stringify(body) });
  const boot = async () => (await fetch(API + '/api/bootstrap', { headers: H(t) })).json();
  await put('/api/records/org/1', { id: 1, name: 'Harbour Strata', categories: ['Customer'] });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'imp47-'));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CE', m.text().slice(0, 400)));
  await signIn(p, email, pw);
  const imp = async (name, csv, n) => { await p.goto(B + '/import'); await p.waitForTimeout(1500); await p.getByRole('button', { name: /^Projects/ }).first().click(); await p.waitForTimeout(400);
    const f = path.join(dir, name); fs.writeFileSync(f, csv); await p.locator('input[type=file]').setInputFiles(f); await p.waitForTimeout(900);
    const ready = (await p.getByText(/ready \(/).innerText()).trim(); const skipped = (await p.getByText(/row\(s\) skipped/).innerText().catch(() => 'none skipped')).trim();
    const ax = (await axe(p)).join(',') || 'clean';
    await p.getByRole('button', { name: new RegExp(`^Import ${n}$`) }).click(); await p.waitForTimeout(2500); return `${ready} / ${skipped} / axe: ${ax}`; };
  const CSV = 'Project ID,Project Name,Status,Customer,Date Start,Date Due,Project Desc,Parent Project,Budget\n81,Tower retrofit,Started,Harbour Strata [1],2027-03-01,2027-06-30,Two boilers,,250000\n82,Phase 1,Draft,,,,,Tower retrofit [81],\n83,Old job,Closed,,,,,,\n84,Weird,Exploded,,,,,,\n';

  // 1 first import
  { const r = await imp('projects.csv', CSV, 3); const pr = (await boot()).projects.filter((x) => x.id >= 81 && x.id <= 84).sort((a, z) => a.id - z.id);
    console.log('1 import:', r, '| saved', pr.map((x) => `${x.id}:${x.status}${x.orgId ? '/org' + x.orgId : ''}${x.parentId ? '/parent' + x.parentId : ''}${x.budget ? '/' + x.budget : ''}`).join(' ')); }

  // 2 add a milestone and wiki, re-import with a new status: they stay
  { const cur = (await boot()).projects.find((x) => x.id === 81);
    const s1 = (await put('/api/simple/projects/81', { ...cur, milestones: [{ id: 1, text: 'Boilers delivered', due: '2027-04-01' }], wiki: 'Site notes', woIds: [] })).status;
    const r = await imp('projects2.csv', CSV.replace('81,Tower retrofit,Started', '81,Tower retrofit,Hold'), 3);
    const pr = (await boot()).projects.find((x) => x.id === 81);
    console.log('2 re-import: milestone saved', s1, '|', r.split(' / axe')[0], '| status', pr.status, '| milestones', pr.milestones.length, '| wiki', pr.wiki); }

  // 3 the project list shows them
  { await p.goto(B + '/projects'); await p.waitForTimeout(2500);
    console.log('3 list: tower', await p.getByText('Tower retrofit').count() > 0, '| phase', await p.getByText('Phase 1').count() > 0, '| axe:', (await axe(p)).join(',') || 'clean'); }

  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
